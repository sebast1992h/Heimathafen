import { addDays, dayIndex, isoWeekday } from "./dates";

type Ev = { date: string; endDate: string | null; repeat: string; skipDates?: string };

/** Liegt der Termin (inkl. Wiederholung) auf diesem Tag? */
export function occursOn(ev: Ev, d: string): boolean {
  if (d < ev.date) return false;
  if (ev.repeat !== "none" && ev.skipDates?.includes(d)) return false; // dieser eine Termin wurde gelöscht oder einzeln geändert
  switch (ev.repeat) {
    case "daily":
      return true;
    case "weekly":
      return isoWeekday(d) === isoWeekday(ev.date);
    case "monthly":
      return d.slice(8) === ev.date.slice(8);
    case "yearly":
      return d.slice(5) === ev.date.slice(5);
    default:
      return d <= (ev.endDate ?? ev.date);
  }
}

type Timed = { date: string; endDate: string | null; repeat: string; allDay: boolean; startTime: string | null; endTime: string | null };
/** Geht der Termin über Mitternacht (einmalig, mit Uhrzeit)? */
export const overNight = (e: Timed) => !e.allDay && e.repeat === "none" && !!e.endDate && e.endDate > e.date;
/** Uhrzeiten eines Termins an diesem Tag: über Nacht bis 24 Uhr und am Folgetag ab 0 Uhr. */
export const daySpan = (e: Timed, d: string) => ({ from: overNight(e) && d > e.date ? "00:00" : e.startTime!, to: overNight(e) && d < e.endDate! ? "24:00" : e.endTime! });
/** Kurzangabe für Listen: am Folgetag „bis 10:00“ statt der Startzeit von gestern. */
export const startLabel = (e: Timed, d: string) => (overNight(e) && d > e.date ? `bis ${e.endTime}` : e.startTime!);

export type Rhythm = { days: string; startsOn: string; repeatUnit?: string; repeatEvery?: number; monthRule?: string };

/** Eigener Abstand: alle N Tage oder Wochen (N > 1) oder monatlich. */
export const isRhythm = (c: { repeatUnit?: string; repeatEvery?: number }) => c.repeatUnit === "month" || (c.repeatEvery ?? 1) > 1;

const weekIndex = (d: string) => Math.floor((dayIndex(d) + 3) / 7);
const monthIndex = (d: string) => Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7));

/** Passt der Tag zum Muster (Wochentag bzw. Tag im Monat), ohne den Abstand zu beachten? */
function fits(c: Rhythm, d: string): boolean {
  if (c.repeatUnit === "day") return true; // alle N Tage zählt nur der Abstand
  if (c.repeatUnit !== "month") {
    const days = c.days === "" ? (isRhythm(c) ? [String(isoWeekday(c.startsOn))] : null) : c.days.split(",");
    return !days || days.includes(String(isoWeekday(d)));
  }
  const [kind, a, b] = (c.monthRule || `day:${Number(c.startsOn.slice(8))}`).split(":");
  if (kind === "nth") {
    if (isoWeekday(d) !== Number(b)) return false;
    return a === "-1" ? addDays(d, 7).slice(5, 7) !== d.slice(5, 7) : Math.ceil(Number(d.slice(8)) / 7) === Number(a);
  }
  const last = addDays(d, 1).slice(8) === "01";
  if (a === "last") return last;
  return Number(d.slice(8)) === Number(a) || (last && Number(a) > Number(d.slice(8))); // 31. im April = 30.
}

/** Nummer des Zyklus seit dem ersten Termin, oder null außerhalb des Rasters. */
export function cycleOf(c: Rhythm, d: string): number | null {
  let first = c.startsOn;
  for (let i = 0; i < 70 && !fits(c, first); i++) first = addDays(first, 1);
  const index = c.repeatUnit === "month" ? monthIndex : c.repeatUnit === "day" ? dayIndex : weekIndex;
  const diff = index(d) - index(first);
  const every = c.repeatEvery || 1;
  return diff % every === 0 ? diff / every : null;
}

/** Gilt die Aufgabe an diesem Tag? days = "1,3,5" oder "" (täglich). */
export function choreActiveOn(c: Rhythm & { onceDate?: string | null; backlog?: boolean }, d: string): boolean {
  if (c.backlog) return false; // Backlog-Aufgaben haben keinen Tag
  if (c.onceDate) return d === c.onceDate;
  if (d < c.startsOn || !fits(c, d)) return false;
  return !isRhythm(c) || cycleOf(c, d) !== null;
}

/** Die nächsten Termine ab einschließlich `from`. */
export function nextDates(c: Rhythm, from: string, count: number, maxDays = 1500): string[] {
  const out: string[] = [];
  for (let i = 0, d = from; i < maxDays && out.length < count; i++, d = addDays(d, 1)) if (choreActiveOn(c, d)) out.push(d);
  return out;
}

/** Jede Woche an mindestens zwei Tagen hintereinander, wie täglich oder Mo–Fr. */
function inARow(c: Rhythm): boolean {
  if (isRhythm(c)) return false;
  const days = c.days ? c.days.split(",").map(Number) : [];
  return !days.length || days.some((d) => days.includes((d % 7) + 1));
}

/**
 * Ältester noch offener Termin vor `today`, oder null. „Offen“ heißt: seitdem wurde nichts erledigt.
 * Mehrere verpasste Termine zählen als einer. Nichts vor `repeatSince` (Rhythmus geändert) und `since`
 * (seit wann Liegengebliebenes mitgenommen wird; gilt nicht für größere Abstände, die das schon taten).
 * Was am Tag darauf ohnehin wieder ansteht (Zähne putzen), gilt nie als liegen geblieben. Bei Mo–Fr
 * zählt deshalb nur der Freitag, und am Montag ist auch der erledigt: Die Aufgabe steht dann regulär an.
 */
export function missedSince(
  c: Rhythm & { onceDate?: string | null; backlog?: boolean; repeatSince?: string | null }, today: string, lastDone?: string | null, since?: string | null,
): string | null {
  if (c.onceDate || c.backlog) return null;
  if (inARow(c) && choreActiveOn(c, today)) return null;
  let from = c.startsOn;
  for (const d of [c.repeatSince, isRhythm(c) ? null : since, lastDone ? addDays(lastDone, 1) : null]) if (d && d > from) from = d;
  if (dayIndex(today) - dayIndex(from) > 800) from = addDays(today, -800);
  for (let d = from; d < today; d = addDays(d, 1)) if (choreActiveOn(c, d) && !choreActiveOn(c, addDays(d, 1))) return d;
  return null;
}

/** Nebeneinander-Anordnung überlappender Termine eines Tages. s/e in Minuten. */
export function layoutDay<T extends { s: number; e: number }>(items: T[]) {
  type Out = T & { lane: number; lanes: number; cluster: number };
  const sorted = [...items].sort((a, b) => a.s - b.s || b.e - a.e);
  const out: Out[] = [];
  let cluster: Out[] = [];
  let laneEnds: number[] = [];
  let clusterEnd = -1;
  let clusterNo = 0;
  const flush = () => {
    for (const c of cluster) c.lanes = laneEnds.length;
    out.push(...cluster);
    cluster = [];
    laneEnds = [];
    clusterEnd = -1;
    clusterNo++;
  };
  for (const it of sorted) {
    if (cluster.length && it.s >= clusterEnd) flush();
    let lane = laneEnds.findIndex((end) => end <= it.s);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(it.e);
    } else laneEnds[lane] = it.e;
    cluster.push({ ...it, lane, lanes: 1, cluster: clusterNo });
    clusterEnd = Math.max(clusterEnd, it.e);
  }
  flush();
  return out;
}

export function repeatLabel(days: string, onceDate?: string | null, overdueSince?: string | null, rhythm?: { repeatUnit?: string; repeatEvery?: number; monthRule?: string; startsOn: string }): string {
  const dm = (d: string) => `${d.slice(8)}.${d.slice(5, 7)}.`;
  if (overdueSince) return `⏰ Überfällig seit ${dm(overdueSince)}`;
  if (onceDate) return `Einmalig am ${dm(onceDate)}`;
  const names = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
  const list = days.split(",").filter(Boolean).map((d) => names[Number(d) - 1]).join(", ");
  if (rhythm && isRhythm(rhythm)) {
    const n = rhythm.repeatEvery || 1;
    if (rhythm.repeatUnit === "day") return `Alle ${n} Tage`;
    if (rhythm.repeatUnit !== "month") return `Alle ${n} Wochen · ${list || names[isoWeekday(rhythm.startsOn) - 1]}`;
    const [kind, a, b] = (rhythm.monthRule || `day:${Number(rhythm.startsOn.slice(8))}`).split(":");
    const when = kind === "nth" ? `${a === "-1" ? "letzten" : `${a}.`} ${names[Number(b) - 1]}` : a === "last" ? "letzten Tag" : `${a}.`;
    return `${n === 1 ? "Monatlich" : n === 12 ? "Jährlich" : `Alle ${n} Monate`} am ${when}`;
  }
  return list || "Täglich";
}
