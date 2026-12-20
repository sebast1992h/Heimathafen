import { and, eq, inArray, lt } from "drizzle-orm";
import { getDb } from "@/db";
import { choreCompletions, chores, families, notifications, users } from "@/db/schema";
import { loadCalItems } from "./calendar-items";
import { nowIn, addDays } from "./dates";
import { notify } from "./push";
import { planChoreReminders, planEventReminders, wallMin } from "./reminders";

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
    plans.push(...planEventReminders(items, login.map((u) => ({ id: u.id, remEventMin: u.remEventMin })), now.date, nowMin));

    const all = db.select().from(chores).where(and(eq(chores.familyId, fam.id), eq(chores.active, true), eq(chores.backlog, false))).all()
      .filter((c) => c.remindTime && c.assigneeId);
    if (all.length) {
      const done = new Set(
        db.select({ id: choreCompletions.choreId }).from(choreCompletions)
          .where(and(eq(choreCompletions.date, now.date), inArray(choreCompletions.choreId, all.map((c) => c.id)))).all().map((r) => r.id),
      );
      plans.push(...planChoreReminders(all, new Set(login.map((u) => u.id)), done, now.date, nowMin));
    }
    await notify(plans.map((p) => ({ familyId: fam.id, ...p })));
  }
  // Alte Meldungen nach 30 Tagen entfernen
  db.delete(notifications).where(lt(notifications.createdAt, at.getTime() - 30 * 86_400_000)).run();
}
