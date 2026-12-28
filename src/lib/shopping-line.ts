// Eine getippte Einkaufszeile wie "Nudeln, 500 g Hackfleisch, 2x Milch" in einzelne Sachen zerlegen.
import { splitIngredient, type Ingredient } from "./ingredients";

export const MAX_LINE_ITEMS = 40;

// Komma zwischen zwei Ziffern trennt nicht ("1,5 l Milch")
export const splitLine = (line: string) => line.split(/\n|;|(?<!\d),|,(?!\d)/).map((s) => s.trim()).filter(Boolean);

export function parseItem(part: string): Ingredient {
  const s = part.replace(/\s+/g, " ").trim();
  const times = s.match(/^(\d+)\s*[x×]\s+(.+)$/i);
  if (times) return { name: times[2], spec: `${times[1]}x` };
  if (!/^(ca\.? |etwa |ungefähr )?[\d½¼¾⅓⅔]/i.test(s)) return { name: s, spec: "" };
  const r = splitIngredient(s);
  // "7up" ist ein Name, keine Menge: ohne Leerzeichen zählt die Zahl nur, wenn eine Einheit folgt ("500g")
  if (/^\d+\p{L}/u.test(s) && !r.spec.includes(" ")) return { name: s, spec: "" };
  return r;
}

export const parseLine = (line: string): Ingredient[] => splitLine(line).map(parseItem).slice(0, MAX_LINE_ITEMS);

/** Gleiche Namen (ohne Groß/Klein) nur einmal; die spätere Menge gilt. */
export function mergeItems(a: Ingredient[], b: Ingredient[]): Ingredient[] {
  const map = new Map<string, Ingredient>();
  for (const it of [...a, ...b]) {
    const item = { name: String(it?.name ?? "").trim().slice(0, 80), spec: String(it?.spec ?? "").trim().slice(0, 40) };
    if (item.name) map.set(item.name.toLowerCase(), item);
  }
  return [...map.values()].slice(0, MAX_LINE_ITEMS);
}
