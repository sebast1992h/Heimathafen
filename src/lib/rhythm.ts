import { isDate } from "./dates";

export type RhythmInput = { repeatUnit: "week" | "month"; repeatEvery: number; monthRule: string; from: string };

/** Größerer Abstand aus dem Formular. null = jede Woche wie bisher, Text = Fehlermeldung. */
export function parseRhythm(fd: FormData, today: string): RhythmInput | string | null {
  const get = (k: string) => String(fd.get(k) ?? "");
  const choice = get("rhythm") || "w1";
  if (choice === "w1") return null;
  const unit = choice === "m1" || (choice === "custom" && get("unit") === "month") ? "month" : "week";
  const every = choice === "w2" ? 2 : choice === "m1" ? 1 : Math.round(Number(get("every")));
  if (!(every >= 1 && every <= (unit === "month" ? 24 : 52))) return unit === "month" ? "Bitte 1 bis 24 Monate wählen." : "Bitte 1 bis 52 Wochen wählen.";
  if (unit === "week" && every === 1) return null;
  const from = get("from") || today;
  if (!isDate(from)) return "Bitte ein Datum für „Ab wann“ wählen.";
  let monthRule = "";
  if (unit === "month") {
    if (get("monthMode") === "nth") {
      const nth = get("nth"), wd = Number(get("weekday"));
      if (!["1", "2", "3", "4", "-1"].includes(nth) || !(wd >= 1 && wd <= 7)) return "Bitte den Wochentag im Monat wählen.";
      monthRule = `nth:${nth}:${wd}`;
    } else {
      const day = get("monthDay"), n = Number(day);
      if (day !== "last" && !(Number.isInteger(n) && n >= 1 && n <= 31)) return "Bitte einen Tag im Monat wählen.";
      monthRule = `day:${day}`;
    }
  }
  return { repeatUnit: unit, repeatEvery: every, monthRule, from };
}
