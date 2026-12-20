import { getSetting } from "./settings";
import { DEFAULT_STATE, isState } from "./holidays";

export type WeekMode = "calendar" | "rolling";
/** weekBack: Tage vor heute in der rollierenden Woche (0–6), der Rest bis 7 Tage liegt danach. */
export type ViewSettings = { weekMode: WeekMode; weekBack: number; state: string; showHolidays: boolean; showSchoolHolidays: boolean };
export const clampBack = (v: unknown) => Math.min(6, Math.max(0, Math.round(Number(v)) || 0));

export function getViewSettings(): ViewSettings {
  const state = getSetting("holiday_state");
  return {
    weekMode: getSetting("week_mode") === "rolling" ? "rolling" : "calendar",
    weekBack: clampBack(getSetting("week_back")),
    state: isState(state) ? state : DEFAULT_STATE,
    showHolidays: getSetting("show_holidays") !== "0",
    showSchoolHolidays: getSetting("show_school_holidays") !== "0",
  };
}
