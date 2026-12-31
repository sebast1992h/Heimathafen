import { withHistory } from "./turns";
import { dueOn } from "./due";
import { rollOverChores } from "./overdue";
import { and, eq, inArray, lt } from "drizzle-orm";
import { getDb } from "@/db";
import { choreCompletions, chores, families, notifications, users } from "@/db/schema";
import { loadCalItems } from "./calendar-items";
import { nowIn, addDays } from "./dates";
import { notify } from "./push";
import { planChoreReminders, planEventReminders, wallMin } from "./reminders";
import { applyAssignees, foodLeft, planFoodReminders, planHealthReminders, planMedReminders } from "./pet-core";
import { toMin } from "./dates";
import { planTripReminders } from "./trip-core";
import { tripsForReminder } from "./trips";
import { reviewReminders } from "./care";
import { dosesOn, getAbsences, healthOf, listPets } from "./pets";

/** Ein Durchlauf: fällige Erinnerungen für Termine und Aufgaben erzeugen und senden. `at` nur für Tests. */
export async function runReminders(at: Date = new Date()) {
  const db = getDb();
  for (const fam of db.select().from(families).all()) {
    const people = db.select().from(users).where(and(eq(users.familyId, fam.id), eq(users.active, true))).all();
    const login = people.filter((p) => p.email); // nur wer sich anmelden kann, kann Meldungen sehen
    if (!login.length) continue;
    const now = nowIn(fam.timezone, at);
    const nowMin = wallMin(now.date, now.time);
    const plans = [];

    const items = loadCalItems({ people, family: { id: fam.id }, canEdit: false }, now.date, addDays(now.date, 1));
    plans.push(...planEventReminders(items, login.map((u) => ({ id: u.id, remEventMin: u.remEventMin, role: u.role })), now.date, nowMin));

    rollOverChores(fam.id, now.date); // auch ohne geöffnete Seite, damit die Erinnerung kommt
    const all = applyAssignees(withHistory(db.select().from(chores).where(and(eq(chores.familyId, fam.id), eq(chores.active, true), eq(chores.backlog, false))).all()), now.date, getAbsences(fam.id))
      .filter((c) => c.remindTime && c.assigneeId);
    if (all.length) {
      const done = new Set(
        db.select({ id: choreCompletions.choreId }).from(choreCompletions)
          .where(and(eq(choreCompletions.date, now.date), inArray(choreCompletions.choreId, all.map((c) => c.id)))).all().map((r) => r.id),
      );
      plans.push(...planChoreReminders(dueOn(all, now.date, now.date), new Set(login.map((u) => u.id)), done, now.date, nowMin));
    }
    await notify(plans.map((p) => ({ familyId: fam.id, ...p })));

    await notify(reviewReminders(fam.id, people, now.date, toMin(now.time)).map((p) => ({ familyId: fam.id, ...p })));

    // Haustiere: Gesundheitstermine, Medikamente und Futter melden wir den Eltern
    const parents = login.filter((u) => u.role !== "child").map((u) => u.id);
    if (parents.length) {
      const list = tripsForReminder(fam.id, now.date, (ms) => nowIn(fam.timezone, new Date(ms)).date);
      await notify(planTripReminders(list, parents, now.date, toMin(now.time)).map((p) => ({ familyId: fam.id, kind: "trip", ...p })));
    }
    const pets = listPets(fam.id);
    if (parents.length && pets.length) {
      const info = new Map(pets.map((p) => [p.id, { petName: p.name, petEmoji: p.emoji ?? "🐾" }]));
      const pp = [
        ...planHealthReminders(pets.flatMap((p) => healthOf(p.id).map((h) => ({ id: h.id, ...info.get(p.id)!, title: h.title, dueOn: h.dueOn }))), parents, now.date),
        ...planMedReminders(dosesOn(pets.map((p) => p.id), now.date).map((d) => ({ ...info.get(d.petId)!, medId: d.medId, name: d.name, dose: d.dose, time: d.time, given: d.given })), parents, now.date, toMin(now.time), toMin),
        ...planFoodReminders(pets.map((p) => ({ id: p.id, ...info.get(p.id)!, foodStartedOn: p.foodStartedOn, left: foodLeft(p, now.date) })), parents),
      ];
      await notify(pp.map((p) => ({ familyId: fam.id, kind: "pet", ...p })));
    }
  }
  // Alte Meldungen nach 30 Tagen entfernen
  db.delete(notifications).where(lt(notifications.createdAt, at.getTime() - 30 * 86_400_000)).run();
}
