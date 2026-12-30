import { and, eq, gte, lte } from "drizzle-orm";
import { getDb } from "@/db";
import { mealPlan } from "@/db/schema";
import { addDays, isTime } from "./dates";
import type { EveningSettings } from "./evening-core";
import { getSetting } from "./settings";
import { departingToday } from "./trips";
export * from "./evening-core";

export function getEveningSettings(): EveningSettings {
  const start = getSetting("evening_start"), end = getSetting("evening_end");
  return {
    on: getSetting("evening_on") === "1",
    start: start && isTime(start) ? start : "18:00",
    end: end && isTime(end) ? end : "20:00",
    weekend: getSetting("evening_weekend") === "1",
  };
}

/** Einstellungen für heute: Am Abend vor einer Reise erscheint die Ansicht auch vor dem Wochenende. */
export function eveningToday(familyId: number, today: string): EveningSettings {
  const s = getEveningSettings();
  return { ...s, weekend: s.weekend || (s.on && departingToday(familyId, addDays(today, 1)).length > 0) };
}

/** Plant die Familie überhaupt mit dem Essensplan? Sonst wäre „Essen planen“ jeden Abend nur lästig. */
export const usesMealPlan = (familyId: number, today: string) =>
  !!getDb().select({ id: mealPlan.id }).from(mealPlan).where(and(eq(mealPlan.familyId, familyId), gte(mealPlan.date, addDays(today, -14)), lte(mealPlan.date, addDays(today, 7)))).get();
