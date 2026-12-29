import { inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { choreCompletions } from "@/db/schema";
import { parseIds, type Turn } from "./pet-core";

/** Hängt an abwechselnde Aufgaben, wer sie wann erledigt hat. Daraus ergibt sich, wer dran ist. */
export function withHistory<T extends { id: number; rotateIds: string }>(rows: T[]): (T & { history?: Turn[] })[] {
  const ids = rows.filter((c) => parseIds(c.rotateIds).length).map((c) => c.id);
  if (!ids.length) return rows;
  const done = getDb().select().from(choreCompletions).where(inArray(choreCompletions.choreId, ids)).all();
  return rows.map((c) => (ids.includes(c.id)
    ? { ...c, history: done.filter((d) => d.choreId === c.id).map((d) => ({ date: d.date, userId: d.pointsUserId ?? d.doneBy })) }
    : c));
}
