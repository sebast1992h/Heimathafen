import { and, eq, inArray, lt, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { choreCompletions, type Chore } from "@/db/schema";
import type { Turn } from "./pet-core";
import { choreActiveOn, missedSince } from "./rules";
import { getSetting } from "./settings";
import { withHistory } from "./turns";

export type DueChore = Chore & { carriedSince?: string; history?: Turn[] };

/** Letzter Tag vor `date`, an dem die Aufgabe erledigt wurde. */
function lastDone(ids: number[], date: string): Map<number, string> {
  if (!ids.length) return new Map();
  const rows = getDb().select({ id: choreCompletions.choreId, last: sql<string>`max(${choreCompletions.date})` }).from(choreCompletions)
    .where(and(inArray(choreCompletions.choreId, ids), lt(choreCompletions.date, date))).groupBy(choreCompletions.choreId).all();
  return new Map(rows.map((r) => [r.id, r.last]));
}

/**
 * Die Aufgaben eines Tages. Was nicht erledigt wurde, bleibt heute stehen (einmal, auch nach mehreren
 * verpassten Terminen), bis es abgehakt ist. Nachgeholtes erscheint auch in der Rückschau.
 */
export function dueOn(rows: Chore[], date: string, today: string): DueChore[] {
  const recurring = rows.filter((c) => !c.onceDate && !c.backlog).map((c) => c.id);
  const last = lastDone(recurring, date);
  const done = new Set(recurring.length
    ? getDb().select({ id: choreCompletions.choreId }).from(choreCompletions).where(and(inArray(choreCompletions.choreId, recurring), eq(choreCompletions.date, date))).all().map((d) => d.id)
    : []);
  const since = getSetting("open_since");
  const out: DueChore[] = [];
  for (const c of rows) {
    const active = choreActiveOn(c, date);
    const doneToday = done.has(c.id);
    const missed = date === today || doneToday ? missedSince(c, date, last.get(c.id), since) : null;
    if (active || doneToday || (date === today && missed)) out.push(missed ? { ...c, carriedSince: missed } : c);
  }
  return withHistory(out);
}

/** Wie dueOn für eine einzelne Aufgabe, etwa beim Abhaken. */
export function withCarry(c: Chore, date: string): DueChore {
  const missed = missedSince(c, date, lastDone([c.id], date).get(c.id), getSetting("open_since"));
  return withHistory([missed ? { ...c, carriedSince: missed } : c])[0];
}
