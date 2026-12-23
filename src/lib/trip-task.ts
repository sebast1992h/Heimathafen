import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { choreCompletions, chores, tripItems, type Chore, type Trip } from "@/db/schema";
import type { Ctx } from "./auth";
import { finishChore } from "./chore-done";
import type { Tx } from "./trips";

/** Aufgaben „Koffer packen“ einer Packliste (eine je Kind). */
export const packTasks = (tripId: number): Chore[] =>
  getDb().select().from(chores).where(and(eq(chores.tripId, tripId), eq(chores.active, true), eq(chores.backlog, false))).all();

export type TaskWish = { userIds: number[]; date: string; points: number };
/** Aufgaben anlegen, anpassen oder entfernen. Schon Erledigtes bleibt, wie es ist. */
export function savePackTasks(tx: Tx, trip: Pick<Trip, "id" | "familyId" | "title">, wish: TaskWish, today: string) {
  const have = packTasks(trip.id);
  const done = (id: number) => !!tx.select().from(choreCompletions).where(eq(choreCompletions.choreId, id)).get();
  const values = { title: `Koffer packen: ${trip.title}`.slice(0, 80), onceDate: wish.date, points: wish.points };
  for (const c of have) {
    if (done(c.id)) continue;
    if (c.assigneeId && wish.userIds.includes(c.assigneeId)) tx.update(chores).set({ ...values, ...(c.onceDate !== wish.date ? { overdueSince: null } : {}) }).where(eq(chores.id, c.id)).run();
    else tx.update(chores).set({ active: false }).where(eq(chores.id, c.id)).run();
  }
  for (const assigneeId of wish.userIds) if (!have.some((c) => c.assigneeId === assigneeId))
    tx.insert(chores).values({ ...values, familyId: trip.familyId, emoji: "🧳", assigneeId, timeOfDay: "day", needsApproval: true, startsOn: today, tripId: trip.id }).run();
}

/** Packliste gelöscht: offene Aufgaben entfallen, erledigte bleiben im Verlauf. */
export function dropPackTasks(tx: Tx, tripId: number) {
  for (const c of packTasks(tripId)) if (!tx.select().from(choreCompletions).where(eq(choreCompletions.choreId, c.id)).get()) tx.update(chores).set({ active: false }).where(eq(chores.id, c.id)).run();
}

/**
 * Nach jeder Änderung: Ist alles aus „Einpacken“ für das Kind abgehakt, gilt die Aufgabe als erledigt (am Tag der Aufgabe, auch wenn der Koffer früher fertig ist).
 * Kommt wieder etwas dazu, ist sie wieder offen, solange die Punkte noch nicht freigegeben sind.
 */
export async function syncPackTasks(ctx: Ctx, tripId: number) {
  const db = getDb(), tasks = packTasks(tripId);
  if (!tasks.length) return;
  const items = db.select().from(tripItems).where(and(eq(tripItems.tripId, tripId), eq(tripItems.dismissed, false), eq(tripItems.phase, "pack"))).all();
  for (const c of tasks) {
    if (!c.onceDate || !c.assigneeId) continue;
    const mine = items.filter((i) => i.userId === c.assigneeId), ready = mine.length > 0 && mine.every((i) => i.checkedAt);
    const comp = db.select().from(choreCompletions).where(eq(choreCompletions.choreId, c.id)).get();
    if (ready && !comp) await finishChore(ctx, c, c.onceDate, { doneBy: c.assigneeId, pointsUserId: c.assigneeId });
    else if (!ready && comp?.status === "pending") db.delete(choreCompletions).where(eq(choreCompletions.id, comp.id)).run();
  }
}
