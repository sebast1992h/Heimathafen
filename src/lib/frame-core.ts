import { isTime } from "./dates";

export type FrameSettings = {
  frameOn: boolean; idleMin: number; seconds: number;
  sleepOn: boolean; sleepStart: string; sleepEnd: string; sleepMode: "clock" | "black";
  source: "upload" | "folder" | "immich"; folder: string; // folder: Unterordner im eingebundenen Bilderordner ("" = ganzer Ordner)
};

/** Unterordner im Bilderordner: nur relativ, ohne "..", ohne Sonderzeichen für andere Betriebssysteme. Gibt null zurück, wenn unzulässig. */
export function safeSubfolder(input: string): string | null {
  const t = input.trim().replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
  if (!t) return "";
  if (t.length > 200 || /[\u0000-\u001f]/.test(t)) return null;
  const parts = t.split("/");
  if (parts.some((x) => x === "" || x === "." || x === "..")) return null;
  return parts.join("/");
}

export const clampInt = (v: unknown, min: number, max: number, dflt: number) => {
  if (v === null || v === undefined || v === "") return dflt;
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : dflt;
};

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/** Liegt die Uhrzeit im Ruhefenster? Das Fenster darf über Mitternacht gehen (22:00–06:30). Gleiche Zeiten = nie. */
export function inSleep(s: Pick<FrameSettings, "sleepOn" | "sleepStart" | "sleepEnd">, nowMin: number): boolean {
  if (!s.sleepOn || !isTime(s.sleepStart) || !isTime(s.sleepEnd)) return false;
  const a = toMin(s.sleepStart), b = toMin(s.sleepEnd);
  if (a === b) return false;
  return a < b ? nowMin >= a && nowMin < b : nowMin >= a || nowMin < b;
}

export type FrameState = "awake" | "frame" | "sleep";
export const WAKE_MS = 2 * 60_000; // nach einer Berührung in der Ruhezeit bleibt das Display so lange an

/** Was soll das Display zeigen? Vorrang: Morgenansicht, dann Ruhemodus, dann Fotorahmen. In der Morgenansicht bleibt das Display immer an. */
export function frameState(o: { sleeping: boolean; morning: boolean; hasPhotos: boolean; frameOn: boolean; idleMs: number; idleMin: number; remote?: boolean }): FrameState {
  if (o.remote) return "sleep"; // von Home Assistant eingeschaltet: geht allem vor, eine Berührung beendet es
  if (o.morning) return "awake";
  if (o.sleeping) return o.idleMs >= WAKE_MS ? "sleep" : "awake";
  if (o.frameOn && o.hasPhotos && o.idleMs >= o.idleMin * 60_000) return "frame";
  return "awake";
}
