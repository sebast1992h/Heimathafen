// Erkennt "Papa: Einkaufen gehen", "Mama und Papa: Elternabend" oder "Alle: Grillen" im Titel eines Google-Termins.
export type Named = { id: number; name: string; aliases?: string | null };
export type Parsed = { title: string; personIds: number[]; matched: boolean };

const norm = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().trim().replace(/\s+/g, " ");
const FAMILY_WORDS = new Set(["alle", "familie", "wir"]);

function index(people: Named[]): Map<string, number | null> {
  const map = new Map<string, number | null>();
  const add = (n: string, id: number) => {
    const k = norm(n);
    if (!k) return;
    map.set(k, map.has(k) && map.get(k) !== id ? null : id); // doppelt vergeben = mehrdeutig
  };
  for (const p of people) {
    add(p.name, p.id);
    if (p.name.includes(" ")) add(p.name.split(/\s+/)[0], p.id); // "Luisa Heine" auch als "Luisa"
    for (const a of (p.aliases ?? "").split(/[,;]/)) add(a, p.id);
  }
  return map;
}

export function parseTitle(title: string, people: Named[]): Parsed {
  const none: Parsed = { title, personIds: [], matched: false };
  const idx = title.indexOf(":");
  if (idx <= 0 || idx > 60) return none;
  const rest = title.slice(idx + 1).trim();
  if (!rest) return none;
  const names = index(people);
  const ids = new Set<number>();
  let family = false;
  const resolve = (word: string): boolean => {
    const k = norm(word);
    if (FAMILY_WORDS.has(k)) return (family = true);
    const id = names.get(k);
    if (id == null) return false;
    ids.add(id);
    return true;
  };
  const parts = title.slice(0, idx).split(/\s*(?:,|;|\/|&|\+|\s+und\s+)\s*/i).map((s) => s.trim()).filter(Boolean);
  if (!parts.length) return none;
  for (const part of parts) {
    if (resolve(part)) continue;
    const words = part.split(/\s+/);
    if (words.length < 2 || !words.every(resolve)) return none; // "Mama Papa: …" = zwei Namen
  }
  return { title: rest, personIds: family ? [] : [...ids], matched: true };
}
