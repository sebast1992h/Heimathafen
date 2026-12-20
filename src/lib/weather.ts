import type { Weather } from "./morning";

// Nur zum Testen überschreibbar, nie produktiv setzen.
const API = () => process.env.WEATHER_API_BASE ?? "https://api.open-meteo.com";
const GEO = () => process.env.GEOCODE_API_BASE ?? "https://geocoding-api.open-meteo.com";
const TTL = 30 * 60_000;
const cache = new Map<string, { at: number; w: Weather | null }>();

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

/** Wetter von heute, 30 Minuten zwischengespeichert; bei Fehlern das letzte bekannte Ergebnis oder null. */
export async function getWeather(lat: number, lon: number, tz = "Europe/Berlin"): Promise<Weather | null> {
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.w;
  try {
    const u = `${API()}/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&timezone=${encodeURIComponent(tz)}&forecast_days=1`;
    const w = parseForecast(await getJson(u));
    cache.set(key, { at: Date.now(), w });
    return w;
  } catch {
    cache.set(key, { at: Date.now() - TTL + 60_000, w: hit?.w ?? null }); // nach Fehler in 1 Minute neu versuchen
    return hit?.w ?? null;
  }
}

export type Place = { name: string; detail: string; lat: number; lon: number };
export async function searchPlaces(q: string): Promise<Place[]> {
  const j = (await getJson(`${GEO()}/v1/search?name=${encodeURIComponent(q)}&count=6&language=de&format=json`)) as { results?: { name: string; latitude: number; longitude: number; admin1?: string; country?: string }[] };
  return (j.results ?? []).map((r) => ({ name: r.name, detail: [r.admin1, r.country].filter(Boolean).join(", "), lat: r.latitude, lon: r.longitude }));
}
