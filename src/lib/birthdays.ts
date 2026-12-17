import { and, eq, gte, lte } from "drizzle-orm";
import { getDb } from "../db";
import { calendarSources, extEvents, googleAccounts } from "../db/schema";
import { addDays } from "./dates";

export type BirthdayItem = {
  name: string;
  date: string;
  today: boolean;
  daysUntil: number;
};

export function isBirthdayInWindow(date: string, today: string): boolean {
  return date >= today && date <= addDays(today, 29);
}

/** Geburtstage für heute plus die folgenden 29 Tage, also einen Zeitraum von 30 Tagen. */
export function getUpcomingBirthdays(familyId: number, today: string): BirthdayItem[] {
  const to = addDays(today, 29);
  const db = getDb();
  const rows = db.select({ event: extEvents, source: calendarSources })
    .from(extEvents)
    .innerJoin(calendarSources, eq(extEvents.sourceId, calendarSources.id))
    .innerJoin(googleAccounts, eq(calendarSources.accountId, googleAccounts.id))
    .where(and(
      eq(googleAccounts.familyId, familyId),
      eq(calendarSources.enabled, true),
      gte(extEvents.date, today),
      lte(extEvents.date, to),
      eq(extEvents.allDay, true),
    ))
    .all();

  const unique = new Map<string, BirthdayItem>();
  for (const { event, source } of rows) {
    if (source.kind !== "birthday" && event.eventType !== "birthday") continue;
    const name = event.rawTitle.trim();
    if (!name) continue;
    const key = `${event.date}\u0000${name.toLocaleLowerCase("de-DE")}`;
    if (!unique.has(key)) {
      const daysUntil = Math.round((Date.parse(`${event.date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
      unique.set(key, { name, date: event.date, today: event.date === today, daysUntil });
    }
  }

  return [...unique.values()].sort((a, b) =>
    a.date.localeCompare(b.date) || a.name.localeCompare(b.name, "de-DE"),
  );
}
