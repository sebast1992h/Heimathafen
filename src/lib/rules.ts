import { isoWeekday } from "./dates";

type Ev = { date: string; endDate: string | null; repeat: string };

/** Liegt der Termin (inkl. Wiederholung) auf diesem Tag? */
export function occursOn(ev: Ev, d: string): boolean {
  if (d < ev.date) return false;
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

/** Gilt die Aufgabe an diesem Tag? days = "1,3,5" oder "" (täglich). */
export function choreActiveOn(c: { days: string; startsOn: string; onceDate?: string | null; backlog?: boolean }, d: string): boolean {
  if (c.backlog) return false; // Backlog-Aufgaben haben keinen Tag
  if (c.onceDate) return d === c.onceDate;
  if (d < c.startsOn) return false;
  return c.days === "" || c.days.split(",").includes(String(isoWeekday(d)));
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

export function repeatLabel(days: string, onceDate?: string | null, overdueSince?: string | null): string {
  if (onceDate && overdueSince) return `⏰ Überfällig seit ${overdueSince.slice(8)}.${overdueSince.slice(5, 7)}.`;
  if (onceDate) return `Einmalig am ${onceDate.slice(8)}.${onceDate.slice(5, 7)}.`;
  if (days === "") return "Täglich";
  const names = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
  return days.split(",").map((d) => names[Number(d) - 1]).join(", ");
}
