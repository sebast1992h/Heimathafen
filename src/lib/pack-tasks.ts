// Legt die Aufgaben aus den Terminregeln an und räumt sie wieder weg. Automatik, daher nicht im Verlauf.
import { and, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { choreCompletions, chores, users } from "@/db/schema";
import { auditOff } from "./audit-context";
import { loadCalItems } from "./calendar-items";
import { addDays } from "./dates";
import { listRules } from "./event-rules";
import { AFTER_LOOKBACK, wantedPacks } from "./rule-core";

/** Noch offene Aufgaben aus Regeln; Erledigtes bleibt für Schätze und Verlauf. */
const open = (familyId: number) => and(
  eq(chores.familyId, familyId), isNotNull(chores.ruleKey), eq(chores.active, true),
  sql`not exists (select 1 from ${choreCompletions} where ${choreCompletions.choreId} = ${chores.id})`,
);
const openList = (familyId: number) => getDb().select({ id: chores.id, key: chores.ruleKey, onceDate: chores.onceDate, overdueSince: chores.overdueSince }).from(chores).where(open(familyId)).all();
const remove = (ids: number[]) => { if (ids.length) auditOff(() => getDb().delete(chores).where(inArray(chores.id, ids)).run()); };
const parse = (key: string) => { const [head, day] = key.split(":"); return { ruleId: parseInt(head, 10), after: head.endsWith("a"), day }; };

/** Vor dem Neuanlegen (Regel geändert) oder beim Löschen. Schon Überfälliges „danach“ übersteht eine Änderung. */
export function dropPackTasks(familyId: number, ruleId: number, keepOverdueFrom?: string) {
  remove(openList(familyId).filter((c) => {
    const k = parse(c.key!);
    return k.ruleId === ruleId && !(keepOverdueFrom && k.after && (c.overdueSince ?? c.onceDate ?? "") < keepOverdueFrom);
  }).map((c) => c.id));
}

export function syncPackTasks(familyId: number, today: string) {
  const db = getDb();
  const rules = listRules(familyId).filter((r) => r.tasks.length);
  const have = db.select({ key: chores.ruleKey }).from(chores).where(and(eq(chores.familyId, familyId), isNotNull(chores.ruleKey))).all();
  if (!rules.length && !have.length) return;
  const people = db.select().from(users).where(and(eq(users.familyId, familyId), eq(users.active, true))).all();
  const tasks = rules.flatMap((r) => r.tasks);
  const horizon = Math.max(0, ...tasks.map((t) => t.days)) + 1;
  const back = tasks.some((t) => t.after) ? AFTER_LOOKBACK + horizon : 0;
  const items = rules.length ? loadCalItems({ people, family: { id: familyId }, canEdit: false }, addDays(today, -back), addDays(today, horizon)) : [];
  const wanted = wantedPacks(items, rules, today);
  const known = new Set(have.map((h) => h.key));
  const keys = new Set(wanted.map((w) => w.key));
  // Termin verschoben oder gelöscht: die offene Aufgabe verschwindet. „Danach“ bleibt, wenn der Termin länger her ist.
  remove(openList(familyId).filter((c) => !keys.has(c.key!) && !(parse(c.key!).after && parse(c.key!).day < addDays(today, -AFTER_LOOKBACK))).map((c) => c.id));
  auditOff(() => db.transaction((tx) => {
    for (const w of wanted) {
      if (known.has(w.key) || w.due > addDays(today, 1) || (w.task.after && w.due < addDays(today, -1))) continue;
      const r = rules.find((x) => x.id === w.ruleId)!, date = w.due < today ? today : w.due;
      tx.insert(chores).values({
        familyId, title: w.task.title, emoji: r.emoji ?? "🎒", assigneeId: w.assigneeId, timeOfDay: w.task.time,
        points: w.task.points, needsApproval: w.task.approval, onceDate: date, startsOn: date, ruleKey: w.key,
      }).run();
    }
  }));
}
