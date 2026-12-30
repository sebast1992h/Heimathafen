// Ein Tag, wie ihn Tagesüberblick und „Bereit für morgen?“ brauchen: Termine, Hinweise, Schule mit Tasche.
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { timetable } from "@/db/schema";
import { allHolidayItems, loadCalItems } from "./calendar-items";
import { isoWeekday } from "./dates";
import { holidaysBetween } from "./holidays";
import { packItems } from "./morning-core";
import { dayHints } from "./rule-core";
import { daySpan, occursOn } from "./rules";
import { getViewSettings } from "./view-settings";

export type SchoolDay = { frei_wegen: string | null; beginn: string | null; ende: string | null; faecher: string[]; tasche: string[] };

/** Lädt einen Zeitraum und gibt eine Funktion zurück, die einen Tag daraus zusammenstellt. */
export function loadDays(who: Parameters<typeof loadCalItems>[0], from: string, to: string) {
  const db = getDb(), vs = getViewSettings(), items = loadCalItems(who, from, to);
  return (d: string) => {
    const own = items.filter((e) => occursOn(e, d));
    const events = [...own.filter((e) => !e.hidden), ...allHolidayItems(d, d, vs)].sort((a, b) => (a.allDay || !a.startTime ? "" : daySpan(a, d).from).localeCompare(b.allDay || !b.startTime ? "" : daySpan(b, d).from));
    // Kein Unterricht: Feiertag, Schulferien oder ein Termin mit „Kein Unterricht“ (gilt für die genannten Personen, sonst für alle)
    const groupOff = holidaysBetween(d, d, vs.state)[0]?.name ?? events.find((e) => e.schoolHoliday)?.title ?? null;
    const lessons = db.select().from(timetable).where(and(eq(timetable.familyId, who.family.id), eq(timetable.weekday, isoWeekday(d)))).all();
    const school = (personId: number): SchoolDay | null => {
      const les = lessons.filter((l) => l.personId === personId).sort((a, b) => a.startTime.localeCompare(b.startTime));
      if (!les.length || !who.people.find((p) => p.id === personId)?.inSchool) return null;
      const off = groupOff ?? own.find((e) => (e.row?.noSchool && (e.personIds.length === 0 || e.personIds.includes(personId))) || (e.offFor && (e.offFor.length === 0 || e.offFor.includes(personId))))?.title ?? null;
      if (off) return { frei_wegen: off, beginn: null, ende: null, faecher: [], tasche: [] };
      return { frei_wegen: null, beginn: les[0].startTime, ende: les.map((l) => l.endTime).sort().at(-1)!, faecher: les.map((l) => l.subject), tasche: packItems(les) };
    };
    return { events, hints: dayHints(own, d), school };
  };
}
