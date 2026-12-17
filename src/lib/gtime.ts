import { addDays, nowIn } from "./dates";

export type Seg = { date: string; endDate: string | null; startTime: string | null; endTime: string | null; allDay: boolean };
type GTime = { date?: string; dateTime?: string };

/** Zeitpunkt (ISO mit Offset) als Wanduhrzeit in der Familien-Zeitzone. */
export const toWall = (tz: string, iso: string) => nowIn(tz, new Date(iso));

/**
 * Google-Start/Ende in Tages-Abschnitte der Familien-Zeitzone umrechnen.
 * Ganztägig: Google-Ende ist exklusiv. Über Mitternacht: ein Abschnitt je Tag (höchstens 14).
 */
export function toSegments(tz: string, start: GTime, end: GTime): Seg[] {
  if (start.date) {
    const last = addDays(end.date ?? addDays(start.date, 1), -1);
    return [{ date: start.date, endDate: last > start.date ? last : null, startTime: null, endTime: null, allDay: true }];
  }
  if (!start.dateTime || !end.dateTime) return [];
  const s = toWall(tz, start.dateTime);
  const e = toWall(tz, end.dateTime);
  if (e.date <= s.date) return [{ date: s.date, endDate: null, startTime: s.time, endTime: e.date < s.date ? s.time : e.time, allDay: false }];
  const lastDay = e.time === "00:00" ? addDays(e.date, -1) : e.date;
  const out: Seg[] = [];
  for (let d = s.date, n = 0; d <= lastDay && n < 14; d = addDays(d, 1), n++) {
    out.push({
      date: d, endDate: null, allDay: false,
      startTime: d === s.date ? s.time : "00:00",
      endTime: d === lastDay && e.time !== "00:00" ? e.time : "23:59",
    });
  }
  return out;
}
