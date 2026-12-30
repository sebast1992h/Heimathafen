/** Zählregeln der Schatzkarten. Ohne Datenbank, damit testbar. */
import { addDays } from "./dates";
import { choreActiveOn } from "./rules";
import { resolveAssignee, type Absence, type Turn } from "./pet-core";

export type CardChore = { id: number; assigneeId: number | null; rotateIds: string; petId: number | null; days: string; startsOn: string; onceDate: string | null; backlog: boolean; active: boolean; repeatUnit?: string; repeatEvery?: number; monthRule?: string; history?: Turn[] };
export type Done = { choreId: number; date: string; userId: number | null; status: "pending" | "approved" };
export type Member = { userId: number; choreIds: number[] };
export type Pause = { fromDate: string; toDate: string | null };
export type DayState = "done" | "waiting" | "open" | "none";

export const parseIds = (s: string) => s.split(",").map(Number).filter((n) => n > 0);

/** Kommt die Aufgabe für eine Karte dieser Person in Frage? Einmalige und Backlog-Aufgaben nicht. */
export function eligible(c: CardChore & { tripId?: number | null }, userId: number): boolean {
  if (!c.active || c.backlog || c.onceDate || c.tripId) return false;
  const rot = parseIds(c.rotateIds);
  if (rot.length) return rot.includes(userId);
  return c.assigneeId === null || c.assigneeId === userId;
}

/** Wie steht ein Tag für diese Teilnehmer? Ein Team schafft ihn nur gemeinsam. */
export function dayState(date: string, members: Member[], chores: Map<number, CardChore>, done: Map<string, Done>, absences: Absence[], team: boolean, skipped?: Set<string>): DayState {
  let due = 0, waiting = false;
  for (const m of members)
    for (const id of m.choreIds) {
      const c = chores.get(id);
      if (!c || !choreActiveOn(c, date)) continue;
      if (skipped?.has(`${id}:${date}`) && !done.has(`${id}:${date}`)) continue; // von den Eltern ausgelassen: wie nicht fällig
      const who = resolveAssignee(c, date, absences);
      if (who !== null && who !== m.userId) continue; // heute ist jemand anderes dran
      due++;
      const d = done.get(`${id}:${date}`);
      // Aufgaben für alle zählen nur für den, der sie erledigt hat (im Team für jeden)
      if (!d || (who === null && !team && d.userId !== m.userId)) return "open";
      if (d.status === "pending") waiting = true;
    }
  return due === 0 ? "none" : waiting ? "waiting" : "done";
}

export const isPaused = (pauses: Pause[], date: string) => pauses.some((p) => p.fromDate <= date && (p.toDate === null || date <= p.toDate));

export type Progress = { streak: number; waiting: number; wonOn: string[] };

/**
 * Geht die Tage ab `from` bis heute durch. Ein offener vergangener Tag setzt auf null,
 * der heutige noch nicht. Pausierte Tage schaden nicht, wartende zählen erst nach der Freigabe.
 */
export function progress(o: { from: string; today: string; days: number; repeats: boolean; pauses: Pause[]; state: (date: string) => DayState }): Progress {
  let streak = 0, waiting = 0;
  const wonOn: string[] = [];
  for (let d = o.from; d <= o.today; d = addDays(d, 1)) {
    const s = o.state(d);
    if (s === "done") streak++;
    else if (s === "waiting") waiting++;
    else if (s === "open" && d < o.today && !isPaused(o.pauses, d)) { streak = 0; waiting = 0; }
    if (streak >= o.days) {
      wonOn.push(d);
      streak = 0;
      waiting = 0;
      if (!o.repeats) break;
    }
  }
  return { streak, waiting, wonOn };
}
