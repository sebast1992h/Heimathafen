import { and, eq, gte, isNotNull, lt, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { choreCompletions, chores, trips } from "@/db/schema";
import { getSetting } from "./settings";
import { auditOff } from "./audit-context";
import { syncPackTasks } from "./pack-tasks";

/**
 * Offene einmalige Aufgaben wandern auf den heutigen Tag mit, bis sie erledigt oder gelöscht werden.
 * „carry_since“ (beim Update gesetzt) verhindert, dass früher verschwundene Aufgaben wieder auftauchen.
 * „Koffer packen“ wandert nur bis zum Abreisetag mit, danach verschwindet die Aufgabe.
 * Ohne passende Aufgaben wird nichts geschrieben.
 */
export function rollOverChores(familyId: number, today: string) {
  syncPackTasks(familyId, today); // erst die Pack-Aufgaben aus den Terminregeln, dann der Übertrag
  auditOff(() => getDb().update(chores)
    .set({ overdueSince: sql`coalesce(${chores.overdueSince}, ${chores.onceDate})`, onceDate: today })
    .where(and(
      eq(chores.familyId, familyId), eq(chores.active, true), eq(chores.backlog, false),
      isNotNull(chores.onceDate), lt(chores.onceDate, today), gte(chores.onceDate, getSetting("carry_since") ?? today),
      sql`(${chores.tripId} is null or exists (select 1 from ${trips} where ${trips.id} = ${chores.tripId} and ${trips.fromDate} >= ${today}))`,
      sql`not exists (select 1 from ${choreCompletions} where ${choreCompletions.choreId} = ${chores.id})`,
    )).run());
}
