import { WeatherHint } from "./TripParts";
import type { Trip } from "@/db/schema";
import type { Ctx } from "@/lib/auth";
import { fmtDM, nowIn } from "@/lib/dates";
import { WEATHERS, weatherNeeds, weatherText } from "@/lib/trip-core";
import { listGear, weatherItems } from "@/lib/trips";
import { getForecast } from "@/lib/weather";

/** Vorschläge passend zur Vorhersage am Reiseziel. Ohne Ort, ohne Internet oder zu früh erscheint einfach nichts. */
export async function TripWeather({ ctx, trip }: { ctx: Ctx; trip: Trip }) {
  if (trip.lat === null || trip.lon === null) return null;
  const days = await getForecast(trip.lat, trip.lon, ctx.tz, trip.fromDate, trip.toDate, nowIn(ctx.tz).date);
  if (!days?.length) return null;
  const off = trip.weatherOff.split(","), gear = listGear(ctx.family.id), last = days.at(-1)!.date;
  return weatherNeeds(days).filter((n) => !off.includes(n.key)).map((n) => {
    const items = weatherItems(trip, ctx.people, n.key, gear);
    if (!items.length) return null;
    return (
      <WeatherHint key={n.key} tripId={trip.id} wkey={n.key} emoji={WEATHERS.find((w) => w.key === n.key)!.emoji} text={weatherText(n)}
        names={[...new Set(items.map((i) => i.name))].join(", ")} count={items.length} link={!ctx.isDisplay} until={last < trip.toDate ? fmtDM(last) : undefined} />
    );
  });
}
