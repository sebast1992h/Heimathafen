import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { pointLedger } from "@/db/schema";

/** Punktestand je Person (Summe des Ledgers). */
export function balances(): Record<number, number> {
  const rows = getDb()
    .select({ userId: pointLedger.userId, total: sql<number>`coalesce(sum(${pointLedger.delta}), 0)` })
    .from(pointLedger)
    .groupBy(pointLedger.userId)
    .all();
  return Object.fromEntries(rows.map((r) => [r.userId, Number(r.total)]));
}
