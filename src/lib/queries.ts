import { dueOn } from "./due";
import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { choreCompletions, chores, pointLedger, redemptions } from "@/db/schema";
import { applyAssignees } from "./pet-core";
import { getAbsences } from "./pets";

/** Punktestand je Person (Summe des Ledgers). */
export function balances(): Record<number, number> {
  const rows = getDb()
    .select({ userId: pointLedger.userId, total: sql<number>`coalesce(sum(${pointLedger.delta}), 0)` })
    .from(pointLedger)
    .groupBy(pointLedger.userId)
    .all();
  return Object.fromEntries(rows.map((r) => [r.userId, Number(r.total)]));
}

/** Punkte, die noch frei sind: Stand abzüglich offener Schatz-Anfragen. */
export function freePoints(): Record<number, number> {
  const out = balances();
  for (const r of getDb().select().from(redemptions).where(eq(redemptions.status, "requested")).all()) out[r.userId] = (out[r.userId] ?? 0) - r.cost;
  return out;
}

export type Progress = Record<number, { done: number; total: number }>;

/**
 * Tagesfortschritt je Person: wie viele ihrer eigenen Aufgaben des Tages sind erledigt?
 * Als erledigt zählt auch, was noch auf die Freigabe wartet (aus Sicht der Person ist es geschafft).
 * Aufgaben "für alle" zählen hier nicht. Personen ohne eigene Aufgaben fehlen im Ergebnis.
 */
export function choreProgress(familyId: number, date: string, today = date): Progress {
  const db = getDb();
  const mine = applyAssignees(dueOn(db.select().from(chores).where(and(eq(chores.familyId, familyId), eq(chores.active, true))).all(), date, today), date, getAbsences(familyId))
    .filter((c) => c.assigneeId !== null);
  if (!mine.length) return {};
  const done = new Set(
    db.select().from(choreCompletions)
      .where(and(eq(choreCompletions.date, date), inArray(choreCompletions.choreId, mine.map((c) => c.id)))).all()
      .map((c) => c.choreId),
  );
  const out: Progress = {};
  for (const c of mine) {
    const p = (out[c.assigneeId!] ??= { done: 0, total: 0 });
    p.total++;
    if (done.has(c.id)) p.done++;
  }
  return out;
}
