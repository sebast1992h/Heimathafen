/**
 * Namen für die Einkaufsliste aufräumen, damit Bring! sie erkennt: „vegane Milch“ wird zu „Milch“ mit dem
 * Zusatz „vegan“, und aus „Zwiebel“ wird der Katalogname „Zwiebeln“. Ohne Datenbank und Netz, damit testbar.
 */

// Nur Eigenschaften, die an der Sache selbst nichts ändern. „passierte“, „gehackte“, „geriebener“ sind eigene Produkte.
const QUALIFIERS: [string, string][] = [
  ["vegan", "vegan"], ["vegetarisch", "vegetarisch"], ["bio", "Bio"], ["frisch", "frisch"], ["laktosefrei", "laktosefrei"],
  ["glutenfrei", "glutenfrei"], ["zuckerfrei", "zuckerfrei"], ["fettarm", "fettarm"], ["ungesüßt", "ungesüßt"], ["ungesalzen", "ungesalzen"],
  ["tiefgekühlt", "tiefgekühlt"], ["regional", "regional"], ["reif", "reif"], ["klein", "klein"], ["groß", "groß"], ["mittelgroß", "mittelgroß"],
];
// Farben nur abtrennen, wenn der Katalog den Rest kennt, den ganzen Namen aber nicht („rote Linsen“, nicht „rote Bete“)
const COLORS = ["rot", "gelb", "grün", "weiß", "schwarz", "braun"];
const ENDINGS = "(?:e|er|en|es|em)?";
const pattern = (stem: string) => new RegExp(`^${stem}${ENDINGS}$`, "iu");
const qualifierOf = (word: string) => QUALIFIERS.find(([stem]) => pattern(stem).test(word))?.[1] ?? null;

export type Catalog = Record<string, string>; // Bring!-Schlüssel -> deutscher Name

function finder(catalog: Catalog) {
  const names = new Map(Object.values(catalog).map((n) => [n.toLocaleLowerCase("de"), n]));
  return (name: string): string | null => {
    const n = name.toLocaleLowerCase("de");
    const umlaut = n.replace(/[aou](?!.*[aou].*[aou])/, (v) => ({ a: "ä", o: "ö", u: "ü" })[v]!);
    const tries = [n, `${n}n`, `${n}en`, `${n}er`, `${n}e`, ...(n.length > 3 ? [`${n}s`] : []), ...(n.length > 4 ? [umlaut, n.replace(/(n|en|e)$/, "")] : [])];
    for (const t of tries) { const hit = names.get(t); if (hit) return hit; }
    return null;
  };
}

export function tidyName(rawName: string, rawSpec: string, catalog: Catalog = {}): { name: string; spec: string } {
  const find = finder(catalog);
  let name = rawName.replace(/\s+/g, " ").trim();
  const found: string[] = [];
  // Führt der Katalog genau diesen Namen („Frische Hefe“), wird nichts zerlegt
  const whole = find(name);
  if (whole && whole.toLocaleLowerCase("de") === name.toLocaleLowerCase("de")) return { name: whole, spec: rawSpec };

  // Nachgestellt: „Milch (laktosefrei)“, „Joghurt, vegan“
  for (let m; (m = name.match(/^(.+?)(?:\s*\(([^()]+)\)|,\s*([^,]+)|\s+(vegan|bio))$/i)); ) {
    const q = qualifierOf((m[2] ?? m[3] ?? m[4]).trim());
    if (!q) break;
    found.unshift(q);
    name = m[1].trim();
  }
  // Vorangestellt: „frische vegane Sahne“, „Bio-Eier“
  for (;;) {
    const m = name.match(/^([\p{L}]+)(?:\s+|-)(.+)$/u);
    const q = m && qualifierOf(m[1]);
    if (!q) break;
    found.push(q);
    name = m[2].trim();
  }

  const exact = find(name);
  if (exact) name = exact;
  else {
    const m = name.match(/^([\p{L}]+)\s+(.+)$/u);
    const color = m && COLORS.find((c) => pattern(c).test(m[1]));
    const rest = color && find(m[2]);
    if (color && rest) { found.push(color); name = rest; }
  }
  if (found.length) name = name.charAt(0).toLocaleUpperCase("de") + name.slice(1);

  const parts = rawSpec.split(", ").map((p) => p.trim()).filter(Boolean);
  for (const q of found) if (!parts.some((p) => p.toLowerCase() === q.toLowerCase())) parts.push(q);
  return { name: name || rawName.trim(), spec: parts.join(", ").slice(0, 40) };
}

/** Woran zwei Einträge als „dasselbe“ gelten: Name und Zusätze, nicht die Menge. „Milch“ und „Milch (vegan)“ sind zweierlei. */
export function itemKey(name: string, spec: string): string {
  const known = new Set([...QUALIFIERS.map(([, label]) => label.toLowerCase()), ...COLORS]);
  const extra = spec.split(",").map((p) => p.trim().toLowerCase()).filter((p) => known.has(p)).sort();
  return [name.trim().toLocaleLowerCase("de"), ...extra].join("|");
}

/** Für den Abgleich: Bring! speichert Katalogsachen unter seinem Schlüssel, angezeigt wird der deutsche Name. */
export function translator(catalog: Catalog) {
  const keys = new Map<string, string>();
  for (const [key, name] of Object.entries(catalog)) if (!keys.has(name.toLocaleLowerCase("de"))) keys.set(name.toLocaleLowerCase("de"), key);
  return {
    toBring: (name: string) => keys.get(name.toLocaleLowerCase("de")) ?? name,
    fromBring: (key: string) => (Object.hasOwn(catalog, key) ? catalog[key] : key),
  };
}
