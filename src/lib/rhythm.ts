import { isDate } from "./dates";

export type RhythmInput = { repeatUnit: "day" | "week" | "month"; repeatEvery: number; monthRule: string; from: string };

export const MAX = { day: [365, "Tage"], week: [52, "Wochen"], month: [24, "Monate"] } as const;

/** Eigener Abstand aus dem Formular. null = täglich bzw. wöchentlich wie bisher, Text = Fehlermeldung. */
export function parseRhythm(fd: FormData, today: string): RhythmInput | string | null {
  const get = (k: string) => String(fd.get(k) ?? "");
  const choice = get("rhythm") || "w1";
  if (choice === "w1") return null;
  const picked = choice === "custom" ? get("unit") : "";
  const unit = choice === "m1" || picked === "month" ? "month" : picked === "day" ? "day" : "week";
  const every = choice === "w2" ? 2 : choice === "m1" ? 1 : Math.round(Number(get("every")));
  const [max, word] = MAX[unit];
  if (!(every >= 1 && every <= max)) return `Bitte 1 bis ${max} ${word} wählen.`;
  if (unit !== "month" && every === 1) return null; // jeden Tag bzw. jede Woche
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
