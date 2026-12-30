import { dueOn } from "./due";
import { VERSION } from "./version";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { choreCompletions, chores, mealPlan, packChecks, timetable, users, type families } from "@/db/schema";
import { allHolidayItems, loadCalItems } from "./calendar-items";
import { sortDishes } from "./courses";
import { addDays, isoWeekday, nowIn } from "./dates";
import { holidaysBetween } from "./holidays";
import { packItems } from "./morning-core";
import { rollOverChores } from "./overdue";
import { announcement } from "./overview-core";
import { applyAssignees } from "./pet-core";
import { quickItems } from "./pet-view";
import { dosesOn, getAbsences, listPets } from "./pets";
import { daySpan, occursOn } from "./rules";
import { listTrips } from "./trips";
import { getViewSettings } from "./view-settings";
import type { CalItem } from "./cal";

const WEEKDAYS = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
const SLOTS = { breakfast: "frueh", lunch: "mittag", dinner: "abend" } as const;
const TIMES = { morning: "morgens", day: "tagsueber", evening: "abends" } as const;

export function dayOverview(family: typeof families.$inferSelect) {
  const db = getDb(), now = nowIn(family.timezone), today = now.date, tomorrow = addDays(today, 1), vs = getViewSettings();
  rollOverChores(family.id, today);
  const people = db.select().from(users).where(and(eq(users.familyId, family.id), eq(users.active, true))).all();
  const nameOf = (id: number | null) => people.find((p) => p.id === id)?.name ?? null;

  // Termine und schulfrei für heute und morgen (wie in der Morgenansicht)
  const items = loadCalItems({ people, family: { id: family.id }, canEdit: false }, today, tomorrow);
  const day = (d: string) => {
    const own = items.filter((e) => occursOn(e, d));
    const events = [...own.filter((e) => !e.hidden), ...allHolidayItems(d, d, vs)].sort((a, b) => (a.allDay || !a.startTime ? "" : daySpan(a, d).from).localeCompare(b.allDay || !b.startTime ? "" : daySpan(b, d).from));
    const groupOff = holidaysBetween(d, d, vs.state)[0]?.name ?? events.find((e) => e.schoolHoliday)?.title ?? null;
    const lessons = db.select().from(timetable).where(and(eq(timetable.familyId, family.id), eq(timetable.weekday, isoWeekday(d)))).all();
    const school = (personId: number) => {
      const les = lessons.filter((l) => l.personId === personId).sort((a, b) => a.startTime.localeCompare(b.startTime));
      if (!les.length || !people.find((p) => p.id === personId)?.inSchool) return null;
      const off = groupOff ?? own.find((e) => (e.row?.noSchool && (e.personIds.length === 0 || e.personIds.includes(personId))) || (e.offFor && (e.offFor.length === 0 || e.offFor.includes(personId))))?.title ?? null;
      if (off) return { frei_wegen: off, beginn: null, ende: null, faecher: [] as string[], tasche: [] as string[] };
      return { frei_wegen: null, beginn: les[0].startTime, ende: les.map((l) => l.endTime).sort().at(-1)!, faecher: les.map((l) => l.subject), tasche: packItems(les) };
    };
    return { events, school };
  };
  const t = day(today), m = day(tomorrow);
  const event = (d: string) => (e: CalItem) => ({
    titel: e.title, von: e.allDay || !e.startTime ? null : daySpan(e, d).from, bis: e.allDay || !e.startTime ? null : daySpan(e, d).to, ganztaegig: e.allDay || !e.startTime,
    ort: e.location, personen: e.personIds.map(nameOf).filter((n): n is string => !!n), tier: e.petName ?? null,
  });

  const active = applyAssignees(dueOn(db.select().from(chores).where(and(eq(chores.familyId, family.id), eq(chores.active, true))).all(), today, today), today, getAbsences(family.id));
  const comps = active.length ? db.select().from(choreCompletions).where(and(eq(choreCompletions.date, today), inArray(choreCompletions.choreId, active.map((c) => c.id)))).all() : [];
  const stateOf = (id: number) => { const c = comps.find((x) => x.choreId === id); return !c ? "offen" as const : c.status === "pending" ? "wartet" as const : "erledigt" as const; };
  const count = (list: typeof active) => {
    const n = { offen: 0, wartet: 0, erledigt: 0 };
    for (const c of list) n[stateOf(c.id)]++;
    return {
      gesamt: list.length, offen: n.offen, wartet_auf_freigabe: n.wartet, erledigt: n.erledigt,
      // alles erledigt UND freigegeben, z. B. als Bedingung für eine Belohnung
      alles_erledigt: list.length > 0 && n.erledigt === list.length,
      offene: list.filter((c) => stateOf(c.id) === "offen").map((c) => ({ titel: c.title, person: nameOf(c.assigneeId), tageszeit: TIMES[c.timeOfDay], ueberfaellig_seit: c.overdueSince ?? c.carriedSince ?? null })),
    };
  };

  const packed = db.select().from(packChecks).where(eq(packChecks.date, today)).all();
  const persons = people.map((p) => {
    const school = t.school(p.id);
    return {
      name: p.name,
      aufgaben: count(active.filter((c) => c.assigneeId === p.id)),
      schule: school && { ...school, tasche_fehlt: school.tasche.filter((i) => !packed.some((c) => c.personId === p.id && c.item === i)) },
      schule_morgen: m.school(p.id),
    };
  });

  const meals = db.select().from(mealPlan).where(and(eq(mealPlan.familyId, family.id), eq(mealPlan.date, today))).all();
  const essen = (Object.keys(SLOTS) as (keyof typeof SLOTS)[])
    .map((slot) => ({ mahlzeit: SLOTS[slot], gerichte: sortDishes(meals.filter((x) => x.slot === slot)).map((x) => x.title) }))
    .filter((x) => x.gerichte.length);

  const pets = listPets(family.id), doses = dosesOn(pets.map((p) => p.id), today);
  const tiere = pets.map((p) => ({
    name: p.name,
    heute: quickItems(p, today, family.timezone, people).map((q) => ({ was: q.label, erledigt: !!q.last })),
    medikamente_offen: doses.filter((d) => d.petId === p.id && !d.given).map((d) => ({ name: d.name, uhrzeit: d.time })),
  }));

  const trips = listTrips(family.id).filter((x) => !x.archivedAt && x.toDate >= today);
  const next = trips.filter((x) => x.fromDate >= today).sort((a, b) => a.fromDate.localeCompare(b.fromDate))[0];
  const reise = {
    abreise_heute: trips.filter((x) => x.fromDate === today).map((x) => x.title),
    laeuft: trips.some((x) => x.fromDate <= today),
    naechste: next ? { titel: next.title, von: next.fromDate, bis: next.toDate, in_tagen: Math.round((Date.parse(next.fromDate) - Date.parse(today)) / 86_400_000) } : null,
  };

  const out = {
    datum: today, uhrzeit: now.time, wochentag: WEEKDAYS[isoWeekday(today) - 1],
    schultag_heute: persons.some((p) => p.schule?.beginn),
    schultag_morgen: persons.some((p) => p.schule_morgen?.beginn),
    aufgaben: count(active),
    personen: persons,
    termine: t.events.map(event(today)),
    termine_morgen: m.events.map(event(tomorrow)),
    essen, tiere, reise,
  };
  return { ...out, version: VERSION, ansage: announcement({ wochentag: out.wochentag, termine: out.termine, personen: persons, essen, abreise: reise.abreise_heute }) };
}
