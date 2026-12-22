import { isTime } from "./dates";
/** Packliste „Heft, Sportbeutel“ → ["Heft", "Sportbeutel"] (ohne Doppelte, Groß-/Kleinschreibung egal). */
export function parseBring(s: string | null | undefined): string[] {
  const seen = new Set<string>(), out: string[] = [];
  for (const raw of (s ?? "").split(/[,;\n]/)) {
    const t = raw.trim().replace(/\s+/g, " ").slice(0, 40);
    if (t && !seen.has(t.toLowerCase())) { seen.add(t.toLowerCase()); out.push(t); }
  }
  return out.slice(0, 30);
}

/** Schultasche für einen Tag: alle Packlisten der Stunden zusammen, in Reihenfolge der Stunden. */
export function packItems(lessons: { startTime: string; bring: string | null }[]): string[] {
  const seen = new Set<string>(), out: string[] = [];
  for (const l of [...lessons].sort((a, b) => a.startTime.localeCompare(b.startTime)))
    for (const it of parseBring(l.bring)) if (!seen.has(it.toLowerCase())) { seen.add(it.toLowerCase()); out.push(it); }
  return out;
}

export type MorningSettings = { on: boolean; start: string; end: string; weekend: boolean; placeName: string; lat: number | null; lon: number | null };

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
/** Läuft die Morgenansicht jetzt? weekday: Mo=1 … So=7, nowMin: Minuten seit Mitternacht. */
export function inMorning(s: Pick<MorningSettings, "on" | "start" | "end" | "weekend">, weekday: number, nowMin: number): boolean {
  if (!s.on) return false;
  if (weekday >= 6 && !s.weekend) return false;
  return nowMin >= toMin(s.start) && nowMin < toMin(s.end);
}

// ---- Wetter ----
export type Weather = { temp: number; code: number; max: number; min: number; rain: number };

export function weatherInfo(code: number): { emoji: string; text: string } {
  if (code === 0) return { emoji: "☀️", text: "Sonnig" };
  if (code <= 2) return { emoji: "🌤️", text: "Heiter" };
  if (code === 3) return { emoji: "☁️", text: "Bewölkt" };
  if (code === 45 || code === 48) return { emoji: "🌫️", text: "Nebel" };
  if (code >= 51 && code <= 57) return { emoji: "🌦️", text: "Nieselregen" };
  if (code >= 61 && code <= 67) return { emoji: "🌧️", text: "Regen" };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { emoji: "❄️", text: "Schnee" };
  if (code >= 80 && code <= 82) return { emoji: "🌦️", text: "Schauer" };
  if (code >= 95) return { emoji: "⛈️", text: "Gewitter" };
  return { emoji: "🌡️", text: "Wechselhaft" };
}

export function clothingHint(w: Weather): string {
  const snow = (w.code >= 71 && w.code <= 77) || w.code === 85 || w.code === 86;
  const wet = (w.code >= 51 && w.code <= 67) || (w.code >= 80 && w.code <= 82) || w.code >= 95 || w.rain >= 50;
  const parts: string[] = [];
  if (snow) parts.push("Schneehose und Handschuhe");
  else if (w.max <= 3) parts.push("Winterjacke, Mütze und Handschuhe");
  else if (w.max <= 10) parts.push("Warme Jacke");
  else if (w.max <= 17) parts.push("Übergangsjacke");
  else if (w.max <= 24) parts.push("Leichte Kleidung");
  else parts.push("Luftige Kleidung, Sonnencreme und Kappe");
  if (wet && !snow) parts.push("Regenjacke und Gummistiefel");
  return parts.join(", ");
}
