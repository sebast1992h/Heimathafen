import { getSetting } from "./settings";
import { isTime } from "./dates";
import type { MorningSettings } from "./morning-core";
export * from "./morning-core";

export function getMorningSettings(): MorningSettings {
  const start = getSetting("morning_start"), end = getSetting("morning_end");
  const lat = Number(getSetting("weather_lat")), lon = Number(getSetting("weather_lon"));
  const has = getSetting("weather_lat") !== null && getSetting("weather_lon") !== null && Number.isFinite(lat) && Number.isFinite(lon);
  return {
    on: getSetting("morning_on") === "1",
    start: start && isTime(start) ? start : "06:00",
    end: end && isTime(end) ? end : "08:30",
    weekend: getSetting("morning_weekend") === "1",
    placeName: getSetting("weather_place") ?? "",
    lat: has ? lat : null, lon: has ? lon : null,
  };
}

