import { WeatherChip } from "./WeatherChip";
import { clothingHint, getMorningSettings, weatherInfo } from "@/lib/morning";
import { getWeather } from "@/lib/weather";

/** Zeigt nichts, solange kein Ort eingestellt ist oder kein Wetter geladen werden kann. */
export async function HeaderWeather({ tz, link }: { tz: string; link: boolean }) {
  const set = getMorningSettings();
  if (set.lat === null || set.lon === null) return null;
  const w = await getWeather(set.lat, set.lon, tz);
  if (!w) return null;
  const info = weatherInfo(w.code);
  return (
    <WeatherChip
      emoji={info.emoji} temp={w.temp} text={info.text} place={set.placeName} link={link} clothing={clothingHint(w)}
      range={`${w.min}° / ${w.max}°${w.rain >= 20 ? ` · Regenrisiko ${w.rain} %` : ""}`}
    />
  );
}
