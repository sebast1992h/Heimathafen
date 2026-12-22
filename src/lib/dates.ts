// Datums-Helfer auf Basis von "YYYY-MM-DD"-Strings (keine Zeitzonen-Fallen).
const DAY = 86_400_000;
const toUTC = (d: string) => {
  const [y, m, dd] = d.split("-").map(Number);
  return Date.UTC(y, m - 1, dd);
};
const fromUTC = (t: number) => new Date(t).toISOString().slice(0, 10);

export const DAY_SHORT = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
export const isDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
export const isTime = (s: unknown): s is string => typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

/** Tage seit 1970 (für Wanduhr-Rechnungen). */
export const dayIndex = (d: string) => Math.round(toUTC(d) / DAY);
export const addDays = (d: string, n: number) => fromUTC(toUTC(d) + n * DAY);
export function isoWeekday(d: string): number {
  const w = new Date(toUTC(d)).getUTCDay();
  return w === 0 ? 7 : w;
}
export const weekStart = (d: string) => addDays(d, 1 - isoWeekday(d));
/** Die 7 Tage der Wochenansicht: Montag bis Sonntag oder rollierend: `back` Tage vor dem Tag, dann der Tag selbst und der Rest bis 7 Tage. */
export const weekDays = (d: string, rolling: boolean, back = 0): string[] => {
  const first = rolling ? addDays(d, -back) : weekStart(d);
  return Array.from({ length: 7 }, (_, i) => addDays(first, i));
};
export function isoWeek(d: string): number {
  const t = new Date(toUTC(d));
  t.setUTCDate(t.getUTCDate() + 4 - isoWeekday(d));
  const jan1 = Date.UTC(t.getUTCFullYear(), 0, 1);
  return Math.ceil(((t.getTime() - jan1) / DAY + 1) / 7);
}
export const dayNum = (d: string) => Number(d.slice(8));
export const fmtDM = (d: string) => `${d.slice(8)}.${d.slice(5, 7)}.`;
export const toMin = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};
export const dowLabel = (d: string) => DAY_SHORT[isoWeekday(d) - 1];

/** Aktuelles Datum und Uhrzeit in der Zeitzone der Familie. */
export function nowIn(tz: string, at: Date = new Date()) {
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  const g = (t: string) => parts.find((p) => p.type === t)!.value;
  return { date: `${g("year")}-${g("month")}-${g("day")}`, time: `${g("hour")}:${g("minute")}` };
}

export const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
export const MONTH_SHORT = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
export const monthLabel = (d: string) => `${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
/** Erster Tag des Monats, n Monate vom Datum entfernt. */
export function addMonths(d: string, n: number): string {
  const t = Number(d.slice(0, 4)) * 12 + (Number(d.slice(5, 7)) - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}-01`;
}
/** Alle Wochen (Mo–So), die den Monat des Datums berühren. */
export function monthGrid(d: string): string[][] {
  const first = d.slice(0, 8) + "01";
  const last = addDays(addMonths(first, 1), -1);
  const weeks: string[][] = [];
  for (let s = weekStart(first); s <= last; s = addDays(s, 7)) weeks.push(Array.from({ length: 7 }, (_, i) => addDays(s, i)));
  return weeks;
}
