// Legt die Pack-Aufgaben aus den Terminregeln an und räumt sie wieder weg. Automatik, daher nicht im Verlauf.
import { and, eq, isNotNull, notInArray, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { choreCompletions, chores, users } from "@/db/schema";
import { auditOff } from "./audit-context";
import { loadCalItems } from "./calendar-items";
import { addDays } from "./dates";
import { listRules } from "./event-rules";
import { wantedPacks } from "./rule-core";

/** Noch offene Pack-Aufgaben (auch einer Regel) entfernen; Erledigtes bleibt für Schätze und Verlauf. */
const openPack = (familyId: number) => and(
  eq(chores.familyId, familyId), isNotNull(chores.ruleKey),
  sql`not exists (select 1 from ${choreCompletions} where ${choreCompletions.choreId} = ${chores.id})`,
);

export function dropPackTasks(familyId: number, ruleId: number) {
  auditOff(() => getDb().delete(chores).where(and(openPack(familyId), sql`${chores.ruleKey} like ${`${ruleId}:%`}`, eq(chores.active, true))).run());
}

export function syncPackTasks(familyId: number, today: string) {
  const db = getDb();
  const rules = listRules(familyId).filter((r) => r.packTitle);
  const have = db.select({ key: chores.ruleKey }).from(chores).where(and(eq(chores.familyId, familyId), isNotNull(chores.ruleKey))).all();
  if (!rules.length && !have.length) return;
  const people = db.select().from(users).where(and(eq(users.familyId, familyId), eq(users.active, true))).all();
  const horizon = Math.max(0, ...rules.map((r) => r.packDaysBefore)) + 1;
  const items = rules.length ? loadCalItems({ people, family: { id: familyId }, canEdit: false }, today, addDays(today, horizon)) : [];
  const wanted = wantedPacks(items, rules, today);
  const known = new Set(have.map((h) => h.key));
  auditOff(() => db.transaction((tx) => {
    // Termin vorbei, verschoben oder gelöscht: die offene Aufgabe verschwindet
    const keys = wanted.map((w) => w.key);
    tx.delete(chores).where(keys.length ? and(openPack(familyId), notInArray(chores.ruleKey, keys)) : openPack(familyId)).run();
    for (const w of wanted) {
      if (known.has(w.key) || w.due > addDays(today, 1)) continue;
      const r = rules.find((x) => x.id === w.ruleId)!, date = w.due < today ? today : w.due;
      tx.insert(chores).values({
        familyId, title: r.packTitle!, emoji: r.emoji ?? "🎒", assigneeId: w.assigneeId, timeOfDay: r.packTime,
        points: r.packPoints, needsApproval: r.packApproval, onceDate: date, startsOn: date, ruleKey: w.key,
      }).run();
    }
  }));
}
