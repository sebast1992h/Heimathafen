// Zerlegt eine Zutatenzeile wie "200 g Mehl" in Name und Menge für die Einkaufsliste.
const UNITS = new Set([
  "kg", "g", "mg", "l", "ml", "cl", "dl", "el", "tl", "esslöffel", "teelöffel", "prise", "prisen", "bund", "bündel", "dose", "dosen",
  "pck", "päckchen", "packung", "packungen", "becher", "zehe", "zehen", "scheibe", "scheiben", "stk", "stück", "stange", "stangen",
  "msp", "messerspitze", "tasse", "tassen", "handvoll", "zweig", "zweige", "kopf", "köpfe", "glas", "gläser", "flasche", "flaschen",
  "würfel", "blatt", "blätter", "cup", "cups", "tbsp", "tsp", "oz", "lb",
]);
const FRACTIONS: Record<string, string> = { "½": "0.5", "¼": "0.25", "¾": "0.75", "⅓": "1/3", "⅔": "2/3" };

export type Ingredient = { name: string; spec: string };

export function splitIngredient(line: string): Ingredient {
  let s = line.replace(/\s+/g, " ").trim();
  for (const [k, v] of Object.entries(FRACTIONS)) s = s.split(k).join(v);
  s = s.replace(/^(ca\.?|etwa|ungefähr)\s+/i, "");
  const clean = (n: string) => n.split(/[,(]/)[0].replace(/^(von|vom)\s+/i, "").trim();
  const m = s.match(/^(\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?(?:\s*[-–]\s*\d+(?:[.,]\d+)?)?)\s*(.*)$/);
  if (!m || !m[2]) return { name: clean(s) || s, spec: "" };
  let [, qty, rest] = m;
  qty = qty.replace(/\s+/g, "");
  const first = rest.split(" ")[0];
  let unit = "";
  if (UNITS.has(first.toLowerCase().replace(/\.$/, ""))) {
    unit = first;
    rest = rest.slice(first.length).trim();
  }
  return { name: clean(rest) || clean(s) || s, spec: [qty, unit].filter(Boolean).join(" ") };
}

/** Menge aus Mealie (Zahl) lesbar machen: 1.5 -> "1,5". */
export const formatQty = (q: number) => String(Math.round(q * 100) / 100).replace(".", ",");
