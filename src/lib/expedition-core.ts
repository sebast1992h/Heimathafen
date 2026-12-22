import { daysUntil } from "./pet-core";

/** So heißt das Ganze in der Oberfläche (hier ändern, wenn dir ein anderer Name besser gefällt). */
export const EXP = { one: "Expedition", many: "Expeditionen", emoji: "🧭" } as const;

export type TaskState = "backlog" | "planned" | "pending" | "done";

/** Stand einer Aufgabe: im Backlog, auf einen Tag gelegt, erledigt (wartet auf Freigabe) oder freigegeben. */
export function taskState(c: { backlog: boolean }, completion?: { status: "pending" | "approved" } | null): TaskState {
  if (completion) return completion.status === "approved" ? "done" : "pending";
  return c.backlog ? "backlog" : "planned";
}

export type Stats = { total: number; done: number; pending: number; planned: number; backlog: number; percent: number; complete: boolean };

/** Fortschritt: wartende Freigaben zählen als geschafft (das Kind hat seinen Teil getan). */
export function stats(states: TaskState[]): Stats {
  const n = (s: TaskState) => states.filter((x) => x === s).length;
  const total = states.length, finished = n("done") + n("pending");
  return { total, done: n("done"), pending: n("pending"), planned: n("planned"), backlog: n("backlog"), percent: total ? Math.round((finished / total) * 100) : 0, complete: total > 0 && finished === total };
}

/** "3 von 8 geschafft" bzw. Hinweis ohne Aufgaben. */
export function progressText(s: Stats): string {
  if (s.total === 0) return "Noch keine Aufgaben";
  if (s.complete) return `Geschafft! Alle ${s.total} Aufgaben erledigt`;
  return `${s.done + s.pending} von ${s.total} geschafft`;
}

export function dueLabel(dueOn: string | null, today: string, complete: boolean): string | null {
  if (!dueOn || complete) return null;
  const n = daysUntil(dueOn, today);
  if (n < 0) return `Wunschtermin überschritten (${dueOn.slice(8)}.${dueOn.slice(5, 7)}.)`;
  if (n === 0) return "Wunschtermin heute";
  if (n === 1) return "Wunschtermin morgen";
  return `Wunschtermin in ${n} Tagen`;
}
