// Import aus SmartFamilyChecklist: liest die Antwort von /api/master-items (ohne Datenbank, gut testbar).
import { normName } from "./trip-core";

export type OldRef = { id: number; name: string };
export type OldItem = { id: number; name: string; factor: number; perDay: boolean; typeIds: number[]; catId: number | null; personIds: number[] };
export type OldData = { items: OldItem[]; types: OldRef[]; cats: OldRef[]; persons: OldRef[] };

const WRONG = "Das ist keine Datei aus SmartFamilyChecklist. Öffne im Browser die Adresse des alten Tools mit /api/master-items am Ende und speichere die Seite.";
const MAX_ITEMS = 3000;
const obj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");

export function parseOldData(raw: string): { data: OldData } | { error: string } {
  let j: unknown;
  try { j = JSON.parse(raw.replace(/^\uFEFF/, "")); } catch { return { error: WRONG }; }
  if (!Array.isArray(j)) return { error: WRONG };
  if (!j.length) return { error: "Die Datei enthält keine Einträge." };
  if (j.length > MAX_ITEMS) return { error: `Die Datei enthält mehr als ${MAX_ITEMS} Einträge.` };
  const maps = { types: new Map<number, string>(), cats: new Map<number, string>(), persons: new Map<number, string>() };
  const refs = (v: unknown, m: Map<number, string>): number[] | null => {
    if (!Array.isArray(v)) return null;
    const ids: number[] = [];
    for (const r of v) {
      const name = obj(r) ? text(r.name, 40) : "";
      if (!obj(r) || !Number.isInteger(r.id) || !name) return null;
      m.set(r.id as number, name);
      ids.push(r.id as number);
    }
    return [...new Set(ids)];
  };
  const items: OldItem[] = [], seen = new Set<number>();
  for (const x of j) {
    if (!obj(x) || !Number.isInteger(x.id) || typeof x.name !== "string") return { error: WRONG };
    const types = refs(x.vacationCategories, maps.types), cats = refs(x.itemCategories, maps.cats), persons = refs(x.persons, maps.persons);
    if (!types || !cats || !persons) return { error: WRONG };
    const name = text(x.name, 80), factor = Number(x.factor);
    if (!name || seen.has(x.id as number)) continue;
    seen.add(x.id as number);
    items.push({ id: x.id as number, name, factor: Number.isFinite(factor) && factor > 0 ? Math.min(999, factor) : 1, perDay: x.isPerDay === true, typeIds: types, catId: cats[0] ?? null, personIds: persons });
  }
  if (!items.length) return { error: "Die Datei enthält keine Einträge." };
  const list = (m: Map<number, string>) => [...m].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, "de"));
  return { data: { items, types: list(maps.types), cats: list(maps.cats), persons: list(maps.persons) } };
}

type Target = { id: number; name: string; sourceKey?: string | null };
/** Vorschlag: gleiche Herkunft, gleicher Name, sonst ein gemeinsames Wort ("Strandurlaub" → "Strand & Baden"). 0 = neu anlegen. */
export function suggestTarget(old: OldRef, targets: Target[]): number {
  const n = normName(old.name);
  const exact = targets.find((t) => t.sourceKey === `sfc:${old.id}`) ?? targets.find((t) => normName(t.name) === n);
  if (exact) return exact.id;
  const words = (s: string) => normName(s).split(/[^a-zäöüß]+/).filter((w) => w.length >= 4);
  const hits = targets.filter((t) => words(t.name).some((w) => n.includes(w)) || words(old.name).some((w) => normName(t.name).includes(w)));
  return hits.length === 1 ? hits[0].id : 0;
}

/** Person über Name, Vorname oder „Weitere Namen im Google-Kalender“. null = bitte wählen. */
export function suggestPerson(old: OldRef, people: { id: number; name: string; aliases: string | null }[]): number | null {
  const n = normName(old.name);
  const names = (p: { name: string; aliases: string | null }) => [p.name, p.name.split(/\s+/)[0], ...(p.aliases ?? "").split(/[,;]/)].map(normName).filter(Boolean);
  const hits = people.filter((p) => names(p).includes(n));
  return hits.length === 1 ? hits[0].id : null;
}

/** Zuordnung alt → neu. Reisearten und Kategorien: 0 = neu anlegen. Personen: 0 = nicht übernehmen, negativ = Tier. */
export type Mapping = { types: Record<number, number>; cats: Record<number, number>; persons: Record<number, number> };
export type ExistingGear = { id: number; name: string; sourceKey: string | null };
export type ImportPlan = {
  insert: (OldItem & { scope: "each" | "once" | "pet"; userIds: number[]; petIds: number[]; sourceKey: string })[];
  remove: number[]; // vorhandene Einträge, die ersetzt werden
  already: number; // schon früher importiert
  kept: number; // gleicher Name, vorhandener bleibt
  noPerson: number; // galt nur für nicht übernommene Personen
};

export function planImport(data: OldData, map: Pick<Mapping, "persons">, existing: ExistingGear[], replace: boolean): ImportPlan {
  const keys = new Set(existing.map((e) => e.sourceKey));
  const others = existing.filter((e) => !e.sourceKey?.startsWith("sfc:"));
  const plan: ImportPlan = { insert: [], remove: [], already: 0, kept: 0, noPerson: 0 };
  const remove = new Set<number>();
  for (const it of data.items) {
    const to = [...new Set(it.personIds.map((p) => map.persons[p] ?? 0))];
    const userIds = to.filter((id) => id > 0), petIds = to.filter((id) => id < 0).map((id) => -id);
    if (it.personIds.length && !userIds.length && !petIds.length) { plan.noPerson++; continue; }
    // Personen und Tiere brauchen je eine eigene Vorlage
    const parts: { scope: "each" | "once" | "pet"; userIds: number[]; petIds: number[]; sourceKey: string }[] = [];
    if (userIds.length || !it.personIds.length) parts.push({ scope: it.personIds.length ? "each" : "once", userIds, petIds: [], sourceKey: `sfc:${it.id}` });
    if (petIds.length) parts.push({ scope: "pet", userIds: [], petIds, sourceKey: `sfc:${it.id}:tier` });
    const fresh = parts.filter((p) => !keys.has(p.sourceKey));
    if (!fresh.length) { plan.already++; continue; }
    const same = others.filter((e) => normName(e.name) === normName(it.name));
    if (same.length && !replace) { plan.kept++; continue; }
    for (const e of same) remove.add(e.id);
    for (const p of fresh) plan.insert.push({ ...it, ...p });
  }
  plan.remove = [...remove];
  return plan;
}
