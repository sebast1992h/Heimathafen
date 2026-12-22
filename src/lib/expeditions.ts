import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { choreCompletions, chores, expeditions, type Chore, type Expedition } from "@/db/schema";
import { stats, taskState, type Stats, type TaskState } from "./expedition-core";

export const listExpeditions = (familyId: number, withArchived = false): Expedition[] =>
  getDb().select().from(expeditions).where(withArchived ? eq(expeditions.familyId, familyId) : and(eq(expeditions.familyId, familyId), eq(expeditions.active, true))).orderBy(asc(expeditions.id)).all();

export const getExpedition = (familyId: number, id: number): Expedition | undefined =>
  getDb().select().from(expeditions).where(and(eq(expeditions.id, id), eq(expeditions.familyId, familyId))).get();

export type ExpTask = { chore: Chore; state: TaskState; doneOn: string | null };

/** Aufgaben je Expedition mit Stand (Backlog, geplant, wartet auf Freigabe, geschafft). */
export function expeditionTasks(familyId: number, expIds: number[]): Map<number, ExpTask[]> {
  const out = new Map<number, ExpTask[]>(expIds.map((i) => [i, []]));
  if (!expIds.length) return out;
  const db = getDb();
  const rows = db.select().from(chores).where(and(eq(chores.familyId, familyId), eq(chores.active, true), inArray(chores.expeditionId, expIds))).all();
  const comps = rows.length ? db.select().from(choreCompletions).where(inArray(choreCompletions.choreId, rows.map((c) => c.id))).all() : [];
  for (const c of rows) {
    const comp = comps.filter((x) => x.choreId === c.id).sort((a, b) => b.date.localeCompare(a.date))[0];
    out.get(c.expeditionId!)?.push({ chore: c, state: taskState(c, comp), doneOn: comp?.date ?? null });
  }
  for (const l of out.values()) l.sort((a, b) => a.chore.sortOrder - b.chore.sortOrder || a.chore.id - b.chore.id);
  return out;
}

export function expeditionStats(familyId: number, ids: number[]): Map<number, Stats> {
  const t = expeditionTasks(familyId, ids);
  return new Map(ids.map((i) => [i, stats((t.get(i) ?? []).map((x) => x.state))]));
}
