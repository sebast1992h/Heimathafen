import { and, gte, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { choreCompletions, type Chore } from "@/db/schema";
import { choreActiveOn, isRhythm, missedSince } from "./rules";

export type DueChore = Chore & { carriedSince?: string };

/**
 * Die Aufgaben eines Tages. Bei größeren Abständen bleibt ein verpasster Termin heute stehen,
 * bis er erledigt ist oder der nächste kommt. Nachgeholtes erscheint auch in der Rückschau.
 */
export function dueOn(rows: Chore[], date: string, today: string): DueChore[] {
  const missed = new Map<number, string>();
  if (date === today) for (const c of rows) { const m = missedSince(c, today); if (m) missed.set(c.id, m); }
  const ids = rows.filter((c) => isRhythm(c) && !c.onceDate).map((c) => c.id);
  const done = ids.length
    ? getDb().select().from(choreCompletions).where(and(inArray(choreCompletions.choreId, ids), gte(choreCompletions.date, [date, ...missed.values()].sort()[0]))).all()
    : [];
  const out: DueChore[] = [];
  for (const c of rows) {
    if (choreActiveOn(c, date)) out.push(c);
    else if (!c.backlog && done.some((d) => d.choreId === c.id && d.date === date)) out.push({ ...c, carriedSince: missed.get(c.id) ?? missedSince(c, date) ?? undefined });
    else {
      const m = missed.get(c.id);
      if (m && !done.some((d) => d.choreId === c.id && d.date >= m && d.date < date)) out.push({ ...c, carriedSince: m });
    }
  }
  return out;
}

/** Wie dueOn für eine einzelne Aufgabe, etwa beim Abhaken. */
export function withCarry(c: Chore, date: string): DueChore {
  return choreActiveOn(c, date) ? c : { ...c, carriedSince: missedSince(c, date) ?? undefined };
}
