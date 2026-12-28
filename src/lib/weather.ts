import { addDays } from "./dates";
import type { Weather } from "./morning";

// Nur zum Testen überschreibbar, nie produktiv setzen.
const API = () => process.env.WEATHER_API_BASE ?? "https://api.open-meteo.com";
const GEO = () => process.env.GEOCODE_API_BASE ?? "https://geocoding-api.open-meteo.com";
const TTL = 30 * 60_000;
const cache = new Map<string, { at: number; ok: number; w: Weather | null }>();
// Ältere Werte werden bei einem Ausfall nicht mehr gezeigt: lieber kein Wetter als ein falscher Kleidungstipp
const MAX_AGE = 3 * 3_600_000, FMAX_AGE = 12 * 3_600_000;

async function getJson(url: string): Promise<unknown> {
  const r = await fetch(url, { signal: AbortSignal.timeout(6000), headers: { accept: "application/json" } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

/** Parst die Antwort der Open-Meteo-Vorhersage (heute). */
export function parseForecast(j: unknown): Weather | null {
  const o = j as { current?: { temperature_2m?: number; weather_code?: number }; daily?: { temperature_2m_max?: number[]; temperature_2m_min?: number[]; precipitation_probability_max?: (number | null)[]; weather_code?: number[] } };
  const t = o?.current?.temperature_2m, d = o?.daily;
  if (typeof t !== "number" || !d?.temperature_2m_max?.length) return null;
  return {
    temp: Math.round(t), code: o.current?.weather_code ?? d.weather_code?.[0] ?? 0,
    max: Math.round(d.temperature_2m_max[0]), min: Math.round(d.temperature_2m_min?.[0] ?? t), rain: Math.round(d.precipitation_probability_max?.[0] ?? 0),
  };
}

/** Wetter von heute, 30 Minuten zwischengespeichert; bei Fehlern das letzte Ergebnis (höchstens 3 Stunden alt) oder null. */
export async function getWeather(lat: number, lon: number, tz = "Europe/Berlin"): Promise<Weather | null> {
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.w;
  try {
    const u = `${API()}/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&timezone=${encodeURIComponent(tz)}&forecast_days=1`;
    const w = parseForecast(await getJson(u));
    cache.set(key, { at: Date.now(), ok: Date.now(), w });
    return w;
  } catch {
    const ok = hit?.ok ?? 0, w = Date.now() - ok < MAX_AGE ? (hit?.w ?? null) : null;
    cache.set(key, { at: Date.now() - TTL + 60_000, ok, w }); // nach Fehler in 1 Minute neu versuchen
    return w;
  }
}

export type Place = { name: string; detail: string; lat: number; lon: number };
export async function searchPlaces(q: string): Promise<Place[]> {
  const j = (await getJson(`${GEO()}/v1/search?name=${encodeURIComponent(q)}&count=6&language=de&format=json`)) as { results?: { name: string; latitude: number; longitude: number; admin1?: string; country?: string }[] };
  return (j.results ?? []).map((r) => ({ name: r.name, detail: [r.admin1, r.country].filter(Boolean).join(", "), lat: r.latitude, lon: r.longitude }));
}

// ---- Vorhersage fürs Reiseziel ----
export type ForecastDay = { date: string; max: number; min: number; rain: number; code: number };
export const FORECAST_DAYS = 16; // so weit reicht Open-Meteo, heute mitgezählt
const FTTL = 3 * 3_600_000;
const fcache = new Map<string, { at: number; ok: number; d: ForecastDay[] | null }>();

export function parseDaily(j: unknown): ForecastDay[] | null {
  const d = (j as { daily?: { time?: string[]; temperature_2m_max?: (number | null)[]; temperature_2m_min?: (number | null)[]; precipitation_probability_max?: (number | null)[]; weather_code?: (number | null)[] } })?.daily;
  if (!Array.isArray(d?.time)) return null;
  const out: ForecastDay[] = [];
  d.time.forEach((date, i) => {
    const max = d.temperature_2m_max?.[i], min = d.temperature_2m_min?.[i];
    if (typeof max === "number" && typeof min === "number") out.push({ date, max: Math.round(max), min: Math.round(min), rain: Math.round(d.precipitation_probability_max?.[i] ?? 0), code: d.weather_code?.[i] ?? 0 });
  });
  return out;
}

/** Tageswerte für den Teil des Zeitraums, den die Vorhersage schon abdeckt. Leer = noch nicht in Reichweite, null = gerade nicht abrufbar. */
export async function getForecast(lat: number, lon: number, tz: string, from: string, to: string, today: string): Promise<ForecastDay[] | null> {
  const last = addDays(today, FORECAST_DAYS - 1), a = from < today ? today : from, b = to > last ? last : to;
  if (a > b) return [];
  const key = `${lat.toFixed(2)},${lon.toFixed(2)},${a},${b}`, hit = fcache.get(key);
  if (hit && Date.now() - hit.at < FTTL) return hit.d;
  try {
    const d = parseDaily(await getJson(`${API()}/v1/forecast?latitude=${lat}&longitude=${lon}&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&timezone=${encodeURIComponent(tz)}&start_date=${a}&end_date=${b}`));
    if (fcache.size > 200) fcache.clear();
    fcache.set(key, { at: Date.now(), ok: Date.now(), d });
    return d;
  } catch {
    const ok = hit?.ok ?? 0, d = Date.now() - ok < FMAX_AGE ? (hit?.d ?? null) : null;
    fcache.set(key, { at: Date.now() - FTTL + 60_000, ok, d }); // nach Fehler in 1 Minute neu versuchen
    return d;
  }
}
