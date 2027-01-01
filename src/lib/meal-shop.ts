/** Einkauf für mehrere geplante Gerichte zusammenfassen (reine Logik). */
import type { Ingredient } from "./ingredients";
import { normText } from "./ai-util";

export type DishNeeds = { dish: string; ingredients: Ingredient[]; extras: Ingredient[]; bought: Ingredient[] };
export type PlanItem = Ingredient & { dishes: string[]; on: boolean };
export const MAX_PLAN_ITEMS = 150;

const AMOUNT = /^(\d+(?:[.,]\d+)?)(?!\s*[-–\/]\s*\d)\s*(.*)$/;
const num = (n: number) => (Math.round(n * 100) / 100).toLocaleString("de-DE", { useGrouping: false });

/** Mengen mit gleicher Einheit werden addiert, alles andere steht mit „+“ nebeneinander. */
export function addSpecs(specs: string[]): string {
  const sums = new Map<string, { unit: string; n: number }>(), rest: string[] = [];
  let unknown = false;
  for (const raw of specs) {
    const s = raw.trim(), m = s.match(AMOUNT);
    if (!s) unknown = true;
    else if (!m) rest.push(s);
    else {
      const unit = m[2].trim(), key = unit.toLowerCase(), old = sums.get(key);
      sums.set(key, { unit: old?.unit ?? unit, n: (old?.n ?? 0) + Number(m[1].replace(",", ".")) });
    }
  }
  const parts = [...[...sums.values()].map((x) => (x.unit === "x" ? `${num(x.n)}x` : `${num(x.n)}${x.unit ? ` ${x.unit}` : ""}`)), ...rest];
  if (unknown && parts.length) parts.push("etwas");
  return parts.join(" + ").slice(0, 40);
}

/** Jede Sache einmal, mit den Gerichten dahinter. Was nur früher einmal dazugekauft wurde, ist nicht angehakt. */
export function planItems(needs: DishNeeds[]): PlanItem[] {
  const map = new Map<string, { name: string; specs: string[]; dishes: Set<string>; on: boolean }>();
  for (const n of needs) {
    const seen = new Set<string>();
    for (const [list, on] of [[n.ingredients, true], [n.extras, true], [n.bought, false]] as const) {
      for (const it of list) {
        const name = String(it?.name ?? "").trim().slice(0, 80), key = normText(name);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        const e = map.get(key) ?? { name, specs: [], dishes: new Set<string>(), on: false };
        if (on) { e.specs.push(String(it.spec ?? "")); e.on = true; }
        e.dishes.add(n.dish);
        map.set(key, e);
      }
    }
  }
  return [...map.values()].map((e) => ({ name: e.name, spec: addSpecs(e.specs), dishes: [...e.dishes], on: e.on }))
    .sort((a, b) => Number(b.on) - Number(a.on) || a.name.localeCompare(b.name, "de")).slice(0, MAX_PLAN_ITEMS);
}
