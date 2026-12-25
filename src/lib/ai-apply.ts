/** Doppelte erkennen und geprüfte Vorschläge speichern. */
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { calendarSources, chores, events, extEvents, googleAccounts, listItems, recipes, timetable } from "@/db/schema";
import { toItems, type Item, type Kind } from "./ai-core";
import { normText, toMin } from "./ai-util";
import { putOnShoppingList, shoppingList } from "./shopping";

export function markDuplicates(familyId: number, items: Item[], pupilId = 0): Item[] {
  const db = getDb();
  const ev = db.select().from(events).where(eq(events.familyId, familyId)).all();
  const ch = db.select().from(chores).where(and(eq(chores.familyId, familyId), eq(chores.active, true))).all();
  const google = db.select({ title: extEvents.rawTitle, date: extEvents.date }).from(extEvents)
    .innerJoin(calendarSources, eq(extEvents.sourceId, calendarSources.id)).innerJoin(googleAccounts, eq(calendarSources.accountId, googleAccounts.id))
    .where(eq(googleAccounts.familyId, familyId)).all();
  const re = db.select().from(recipes).where(eq(recipes.familyId, familyId)).all();
  const lessons = pupilId ? db.select().from(timetable).where(and(eq(timetable.familyId, familyId), eq(timetable.personId, pupilId))).all() : [];
  let open: string[] | null = null;
  const onList = () => (open ??= db.select().from(listItems).where(and(eq(listItems.listId, shoppingList(familyId).id), eq(listItems.deleted, false), eq(listItems.checked, false))).all().map((i) => normText(i.text)));
  return items.map((i) => {
    const dup = i.type === "event" ? ev.some((e) => e.date === i.date && normText(e.title) === normText(i.title))
        || google.some((e) => e.date === i.date && ` ${normText(e.title)} `.includes(` ${normText(i.title)} `))
      : i.type === "task" ? ch.some((c) => c.onceDate === i.date && normText(c.title) === normText(i.title) && (c.assigneeId ?? 0) === i.personId)
      : i.type === "shopping" ? onList().includes(normText(i.name))
      : i.type === "lesson" ? lessons.some((l) => l.weekday === i.weekday && l.startTime === i.startTime)
      : re.some((r) => normText(r.title) === normText(i.title));
    return { ...i, dup };
  });
}

type Ctx = { familyId: number; userId: number; today: string; people: { id: number; name: string; role: string; inSchool: boolean }[] };

/** Prüft die ausgewählten Einträge. Die Angaben kommen aus dem Browser. */
export function checkItems(c: Ctx, kind: Kind, input: unknown, pupilId: number): { items: Item[] } | { error: string } {
  const rows = Array.isArray(input) ? (input.slice(0, 60) as Record<string, unknown>[]) : [];
  if (!rows.length) return { error: "Bitte mindestens einen Eintrag auswählen." };
  const nameOf = (id: unknown) => c.people.find((p) => p.id === Number(id))?.name ?? "";
  const of = (t: string) => rows.filter((r) => r?.type === t).map((r) => ({ ...r, person: nameOf(r.personId), unsure: false }));
  const data = kind === "post"
    ? { events: of("event"), tasks: of("task"), shopping: of("shopping") }
    : kind === "timetable" ? { lessons: of("lesson") }
    : { title: rows[0]?.title, ingredients: (Array.isArray(rows[0]?.ingredients) ? (rows[0].ingredients as { name?: unknown; spec?: unknown }[]) : []).map((i) => ({ name: i?.name, amount: i?.spec })) };
  const items = toItems(kind, data, c.people);
  if (items.length !== rows.length) return { error: "Ein Eintrag hat keinen Titel. Bitte prüfen." };
  for (const i of items) {
    const label = i.type === "shopping" ? i.name : i.type === "lesson" ? i.subject : i.title;
    if ((i.type === "event" || i.type === "task") && !i.date) return { error: `Bitte für „${label}“ ein Datum wählen.` };
    if (i.type === "event" && i.startTime && !i.endTime) {
      const end = Math.min(toMin(i.startTime) + 60, 23 * 60 + 59);
      i.endTime = `${String(Math.floor(end / 60)).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}`;
    }
    if (i.type === "lesson" && (!i.startTime || !i.endTime || toMin(i.endTime) <= toMin(i.startTime))) return { error: `Bitte für „${label}“ Beginn und Ende prüfen.` };
  }
  if (kind === "timetable" && !c.people.some((p) => p.id === pupilId && p.inSchool)) return { error: "Bitte ein Schulkind wählen." };
  return { items };
}

/** Speichert die ausgewählten Einträge in einem Schritt oder gar nicht. */
export function applyItems(c: Ctx, kind: Kind, input: unknown, pupilId: number): { ok: true; added: number } | { error: string } {
  const checked = checkItems(c, kind, input, pupilId);
  if ("error" in checked) return checked;
  const { items } = checked;
  const db = getDb();
  db.transaction((tx) => {
    for (const i of items) {
      if (i.type === "event") {
        tx.insert(events).values({
          familyId: c.familyId, createdBy: c.userId, title: i.title, date: i.date, endDate: i.endDate || null, location: i.location || null,
          allDay: !i.startTime, startTime: i.startTime || null, endTime: i.startTime ? i.endTime : null,
          personId: i.personId || null, personIds: i.personId ? String(i.personId) : "",
        }).run();
      } else if (i.type === "task") {
        const child = c.people.find((p) => p.id === i.personId)?.role === "child";
        tx.insert(chores).values({
          familyId: c.familyId, title: i.title, assigneeId: i.personId || null, onceDate: i.date, startsOn: i.date < c.today ? i.date : c.today,
          points: child ? 1 : 0, needsApproval: child,
        }).run();
      } else if (i.type === "shopping") putOnShoppingList(c.familyId, i.name, i.amount);
      else if (i.type === "lesson") {
        tx.insert(timetable).values({ familyId: c.familyId, personId: pupilId, weekday: i.weekday, startTime: i.startTime, endTime: i.endTime, subject: i.subject, room: i.room || null }).run();
      } else tx.insert(recipes).values({ familyId: c.familyId, source: "free", title: i.title, emoji: "🍽️", ingredientsJson: JSON.stringify(i.ingredients) }).run();
    }
  });
  return { ok: true, added: items.length };
}
