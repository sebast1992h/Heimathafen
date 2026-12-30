import { and, eq, inArray, lt, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { choreCompletions, choreSkips, type Chore } from "@/db/schema";
import type { Turn } from "./pet-core";
import { choreActiveOn, missedSince } from "./rules";
import { getSetting } from "./settings";
import { withHistory } from "./turns";

export type DueChore = Chore & { carriedSince?: string; history?: Turn[] };

/** Letzter Tag vor `date`, an dem die Aufgabe erledigt oder ausgelassen wurde. Beides räumt Liegengebliebenes weg. */
function lastDone(ids: number[], date: string): Map<number, string> {
  const out = new Map<number, string>();
  if (!ids.length) return out;
  for (const t of [choreCompletions, choreSkips])
    for (const r of getDb().select({ id: t.choreId, last: sql<string>`max(${t.date})` }).from(t).where(and(inArray(t.choreId, ids), lt(t.date, date))).groupBy(t.choreId).all())
      if (r.last > (out.get(r.id) ?? "")) out.set(r.id, r.last);
  return out;
}

const onDay = (t: typeof choreCompletions | typeof choreSkips, ids: number[], date: string) =>
  new Set(ids.length ? getDb().select({ id: t.choreId }).from(t).where(and(inArray(t.choreId, ids), eq(t.date, date))).all().map((r) => r.id) : []);

/**
 * Die Aufgaben eines Tages. Was nicht erledigt wurde, bleibt heute stehen (einmal, auch nach mehreren
 * verpassten Terminen), bis es abgehakt ist. Nachgeholtes erscheint auch in der Rückschau.
 * Für diesen Tag Ausgelassenes fehlt, außer es wurde trotzdem erledigt.
 */
export function dueOn(rows: Chore[], date: string, today: string): DueChore[] {
  const recurring = rows.filter((c) => !c.onceDate && !c.backlog).map((c) => c.id);
  const last = lastDone(recurring, date);
  const ids = rows.map((c) => c.id), done = onDay(choreCompletions, ids, date), skipped = onDay(choreSkips, ids, date);
  const since = getSetting("open_since");
  const out: DueChore[] = [];
  for (const c of rows) {
    const active = choreActiveOn(c, date);
    const doneToday = !c.onceDate && !c.backlog && done.has(c.id);
    if (skipped.has(c.id) && !done.has(c.id)) continue;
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
