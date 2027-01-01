/** Gespeicherte Essensvorlieben und die zuletzt gewählten Einstellungen für Vorschläge. */
import { cleanOptions, cleanPrefs, type Options, type Prefs } from "./meal-suggest";
import { getSetting } from "./settings";

const read = (key: string): unknown => {
  try { return JSON.parse(getSetting(key) ?? ""); } catch { return null; }
};
export const getMealPrefs = (): Prefs => cleanPrefs(read("meal_prefs"));
export const getSuggestOptions = (): Options => cleanOptions(read("meal_suggest_last"));
