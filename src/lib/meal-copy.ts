// Planung beim Kopieren von Mahlzeiten (einzeln, Tag oder Woche). Reine Logik ohne Datenbank.
import { addDays, weekStart } from "./dates";

export type MealRow = { date: string; slot: string; recipeId: number | null; title: string; emoji: string | null; leftover: boolean; course: string };
export type Target = { date: string; slot: string };
export type CopyPlan = { insert: MealRow[]; clear: Target[]; copied: number; replaced: number; skipped: number };

/** Kopiert Mahlzeiten als Ganzes (mit allen Gängen). Gezählt werden Mahlzeiten, nicht Gerichte. */
export function planCopy(sources: MealRow[], map: (m: MealRow) => Target | null, existing: Target[], overwrite: boolean): CopyPlan {
  const taken = new Set(existing.map((e) => `${e.date}|${e.slot}`));
  const groups = new Map<string, MealRow[]>();
  for (const m of sources) {
    const k = `${m.date}|${m.slot}`;
    groups.set(k, [...(groups.get(k) ?? []), m]);
  }
  const plan: CopyPlan = { insert: [], clear: [], copied: 0, replaced: 0, skipped: 0 };
  const seen = new Set<string>();
  for (const dishes of groups.values()) {
    const t = map(dishes[0]);
    if (!t) continue;
    const key = `${t.date}|${t.slot}`;
    if (seen.has(key)) continue; // zwei Quellen auf dasselbe Ziel: die erste gewinnt
    seen.add(key);
    if (taken.has(key)) {
      if (!overwrite) { plan.skipped++; continue; }
      plan.replaced++;
      plan.clear.push(t);
    }
    plan.copied++;
    plan.insert.push(...dishes.map((m) => ({ ...m, date: t.date, slot: t.slot })));
  }
  return plan;
}

/** Verschiebt alle Tage einer Woche so, dass die Quellwoche auf die Woche des Zieldatums fällt. */
export function weekShift(fromDate: string, toDate: string): (date: string) => string {
  const a = weekStart(fromDate), b = weekStart(toDate);
  const days = Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8))) / 86_400_000);
  return (d) => addDays(d, days);
}
