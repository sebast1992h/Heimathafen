import { inMorning } from "./morning-core";

/** „Bereit für morgen?“: das Gegenstück zur Morgenansicht. `weekend`: auch am Freitag- und Samstagabend. */
export type EveningSettings = { on: boolean; start: string; end: string; weekend: boolean };

/** Läuft die Abendansicht jetzt? Es zählt der Wochentag von morgen. weekday: Mo=1 … So=7. */
export const inEvening = (s: EveningSettings, weekday: number, nowMin: number) => inMorning(s, (weekday % 7) + 1, nowMin);

/** So lange ohne Berührung, bis die Abendansicht am Wanddisplay erscheint: Sie reißt niemanden aus dem Bedienen. */
export const EVENING_IDLE_MS = 60_000;

export type Open = { packs: number; tasks: number; doses: number; meal: boolean; trips: number };
/** Was fehlt noch? Kurze Stichworte für die Kopfzeile, leer = alles bereit. */
export function openPoints(o: Open): string[] {
  const n = (k: number, one: string, many: string) => (k > 0 ? [`${k} ${k === 1 ? one : many}`] : []);
  return [
    ...n(o.packs, "Tasche packen", "Taschen packen").map((t) => `🎒 ${t}`),
    ...n(o.trips, "Packliste", "Packlisten").map((t) => `🧳 ${t}`),
    ...n(o.tasks, "Aufgabe", "Aufgaben").map((t) => `📋 ${t}`),
    ...n(o.doses, "Medikament", "Medikamente").map((t) => `💊 ${t}`),
    ...(o.meal ? ["🍽️ Essen planen"] : []),
  ];
}
