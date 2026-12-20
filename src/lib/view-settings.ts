import { getSetting } from "./settings";
import { DEFAULT_STATE, isState } from "./holidays";

export type WeekMode = "calendar" | "rolling";
export type ViewSettings = { weekMode: WeekMode; state: string; showHolidays: boolean };

export function getViewSettings(): ViewSettings {
  const state = getSetting("holiday_state");
  return {
    weekMode: getSetting("week_mode") === "rolling" ? "rolling" : "calendar",
    state: isState(state) ? state : DEFAULT_STATE,
    showHolidays: getSetting("show_holidays") !== "0",
  };
}
