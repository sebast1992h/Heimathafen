import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { tripCategories, tripGear, tripGearTypes, tripTypes, type TripCategory, type TripType } from "@/db/schema";
import { parseIds } from "./backlog";
import { isGroup, normName, type GearRule } from "./trip-core";
import { SEED_CATEGORIES, SEED_GEAR, SEED_TYPES } from "./trip-seed";

export type Db = ReturnType<typeof getDb>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

// ---- Vorlagen ----
export const listTripTypes = (familyId: number): TripType[] =>
  getDb().select().from(tripTypes).where(eq(tripTypes.familyId, familyId)).orderBy(asc(tripTypes.sortOrder), asc(tripTypes.id)).all();
export const listTripCategories = (familyId: number): TripCategory[] =>
  getDb().select().from(tripCategories).where(eq(tripCategories.familyId, familyId)).orderBy(asc(tripCategories.sortOrder), asc(tripCategories.id)).all();

/** Alle Vorlagen-Einträge der Familie, mit Reisearten und aufgelösten Listenfeldern. */
export function listGear(familyId: number): GearRule[] {
  const db = getDb();
  const rows = db.select().from(tripGear).where(eq(tripGear.familyId, familyId)).orderBy(asc(tripGear.id)).all();
  const links = new Map<number, number[]>();
  for (const l of db.select({ g: tripGearTypes.gearId, t: tripGearTypes.typeId }).from(tripGearTypes).innerJoin(tripGear, eq(tripGear.id, tripGearTypes.gearId)).where(eq(tripGear.familyId, familyId)).all())
    links.set(l.g, [...(links.get(l.g) ?? []), l.t]);
  return rows.map((r) => ({
    id: r.id, name: r.name, categoryId: r.categoryId, scope: r.scope, groups: r.groups.split(",").filter(isGroup), userIds: parseIds(r.userIds),
    species: r.species.split(",").filter(Boolean), amount: r.amount, perDay: r.perDay, maxQty: r.maxQty, phase: r.phase, overnight: r.overnight,
    always: r.always, typeIds: links.get(r.id) ?? [], weather: r.weather,
  }));
}

/** Nur Einträge dieser Familie (Schutz vor fremden Nummern aus dem Browser). */
export function ownGearIds(familyId: number, ids: number[]): number[] {
  const want = [...new Set(ids)].filter((n) => Number.isInteger(n) && n > 0);
  if (!want.length) return [];
  return getDb().select({ id: tripGear.id }).from(tripGear).where(and(eq(tripGear.familyId, familyId), inArray(tripGear.id, want))).all().map((r) => r.id);
}

export const nextSort = (rows: { sortOrder: number }[]) => Math.max(0, ...rows.map((r) => r.sortOrder)) + 1;

/**
 * Legt fehlende Reisearten und Kategorien der Startvorlage an, mit `gear` auch die Einträge.
 * Beliebig oft aufrufbar: Vorhandenes (gleiche Herkunft oder gleicher Name) bleibt, wie es ist.
 */
export function applySeed(familyId: number, gear: boolean): number {
  const types = listTripTypes(familyId), cats = listTripCategories(familyId);
  const have = getDb().select({ key: tripGear.sourceKey, name: tripGear.name }).from(tripGear).where(eq(tripGear.familyId, familyId)).all();
  const keys = new Set(have.map((h) => h.key)), others = new Set(have.filter((h) => !h.key?.startsWith("seed:")).map((h) => normName(h.name)));
  return getDb().transaction((tx) => {
    const find = (rows: { id: number; name: string; sourceKey: string | null }[], key: string, name: string) =>
      (rows.find((r) => r.sourceKey === `seed:${key}`) ?? rows.find((r) => normName(r.name) === normName(name)))?.id;
    let sort = nextSort(types);
    const typeIds = new Map<string, number>(SEED_TYPES.map((t) => [t.key, find(types, t.key, t.name)
      ?? tx.insert(tripTypes).values({ familyId, name: t.name, emoji: t.emoji, sortOrder: sort++, sourceKey: `seed:${t.key}` }).returning().get().id]));
    sort = nextSort(cats);
    const catIds = new Map<string, number>(SEED_CATEGORIES.map((c) => [c.key, find(cats, c.key, c.name)
      ?? tx.insert(tripCategories).values({ familyId, name: c.name, emoji: c.emoji, sortOrder: sort++, sourceKey: `seed:${c.key}` }).returning().get().id]));
    if (!gear) return 0;
    let n = 0;
    for (const g of SEED_GEAR) {
      if (keys.has(`seed:${g.key}`) || others.has(normName(g.name))) continue;
      const id = tx.insert(tripGear).values({
        familyId, name: g.name, categoryId: catIds.get(g.cat) ?? null, scope: g.scope, groups: (g.groups ?? []).join(","), species: (g.species ?? []).join(","),
        amount: g.amount ?? 1, perDay: !!g.perDay, maxQty: g.max ?? null, phase: g.phase ?? "pack", overnight: !!g.overnight, always: !g.types, weather: g.weather ?? null,
        sourceKey: `seed:${g.key}`,
      }).returning().get().id;
      for (const t of g.types ?? []) tx.insert(tripGearTypes).values({ gearId: id, typeId: typeIds.get(t)! }).run();
      n++;
    }
    return n;
  });
}
