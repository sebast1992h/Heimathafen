"use server";

import { listPets } from "@/lib/pets";
import { audited } from "@/lib/audit";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { tripCategories, tripGear, tripGearTypes, tripItems, tripTypes } from "@/db/schema";
import { getContext } from "@/lib/auth";
import { parseIds } from "@/lib/backlog";
import { nowIn } from "@/lib/dates";
import { isGroup, isPhase, isScope, isWeatherKey, normName } from "@/lib/trip-core";
import { parseOldData, planImport, suggestPerson, suggestTarget, type ExistingGear, type Mapping, type OldItem, type OldRef } from "@/lib/trip-import";
import { SPECIES } from "@/lib/pet-core";
import { addGearToTrips, applySeed, listTripCategories, listTripTypes, nextSort, ownGearIds } from "@/lib/trips";
import type { Result } from "@/lib/types";

const ok = { ok: true } as const;
const fail = (error: string) => ({ error });
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const refresh = () => revalidatePath("/", "layout");

async function needEdit() {
  const ctx = await getContext();
  if (!ctx) redirect("/login");
  return ctx.canEdit ? ctx : null;
}
const LOCKED = fail("Zum Bearbeiten bitte erst entsperren (Schloss oben rechts).");

// ============ Vorlagen ============
/** Erster Start: Startvorlage übernehmen oder nur Reisearten und Kategorien anlegen. Auch später, um Fehlendes zu ergänzen. */
export const startTemplates = audited("startTemplates", async (withGear: boolean): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  applySeed(ctx.family.id, withGear);
  refresh();
  return ok;
});

/** "1,5" oder "1.5" → 1.5; Unsinn → null */
function parseAmount(s: string): number | null {
  const n = Number(s.replace(",", "."));
  return s && Number.isFinite(n) && n > 0 && n <= 999 ? Math.round(n * 100) / 100 : null;
}

export const saveGear = audited("saveGear", async (fd: FormData): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const db = getDb(), fam = ctx.family.id;
  const id = Number(fd.get("id")) || 0;
  if (id && !ownGearIds(fam, [id]).length) return fail("Eintrag nicht gefunden.");
  const name = str(fd, "name").slice(0, 80);
  if (!name) return fail("Bitte einen Namen eingeben.");
  const scope = str(fd, "scope"), phase = str(fd, "phase"), weather = str(fd, "weather");
  if (!isScope(scope) || !isPhase(phase)) return fail("Bitte die Auswahl prüfen.");
  const amount = parseAmount(str(fd, "amount"));
  if (amount === null) return fail("Bitte eine Menge größer als 0 eingeben.");
  const perDay = str(fd, "amountMode") === "day";
  const maxRaw = str(fd, "maxQty"), max = Math.round(Number(maxRaw));
  if (perDay && maxRaw && !(max >= 1 && max <= 999)) return fail("Die Obergrenze muss eine Zahl ab 1 sein.");
  const persons = scope === "each" || scope === "once";
  const always = fd.get("always") === "on";
  const typeIds = always ? [] : fd.getAll("typeId").map(Number).filter((n) => listTripTypes(fam).some((t) => t.id === n));
  if (!always && !typeIds.length) return fail("Bitte mindestens eine Reiseart wählen oder „Immer dabei“.");
  const cat = Number(fd.get("categoryId")) || null;
  const values = {
    name, scope, phase, amount, perDay, maxQty: perDay && maxRaw ? max : null, always,
    categoryId: cat && listTripCategories(fam).some((c) => c.id === cat) ? cat : null,
    groups: persons ? fd.getAll("group").map(String).filter(isGroup).join(",") : "",
    userIds: persons ? fd.getAll("userId").map(Number).filter((n) => ctx.people.some((p) => p.id === n)).join(",") : "",
    species: persons ? "" : fd.getAll("species").map(String).filter((s) => s in SPECIES).join(","),
    petIds: persons ? "" : fd.getAll("petId").map(Number).filter((n) => listPets(fam, true).some((p) => p.id === n)).join(","),
    overnight: fd.get("overnight") === "on",
    weather: isWeatherKey(weather) ? weather : null,
  };
  db.transaction((tx) => {
    const gid = id || tx.insert(tripGear).values({ ...values, familyId: fam }).returning().get().id;
    if (id) tx.update(tripGear).set(values).where(eq(tripGear.id, id)).run();
    tx.delete(tripGearTypes).where(eq(tripGearTypes.gearId, gid)).run();
    for (const typeId of new Set(typeIds)) tx.insert(tripGearTypes).values({ gearId: gid, typeId }).run();
    if (fd.get("addToTrips") === "on" && !values.weather)
      addGearToTrips(tx, fam, ctx.people, { ...values, id: gid, groups: values.groups.split(",").filter(isGroup), userIds: parseIds(values.userIds), species: values.species.split(",").filter(Boolean), petIds: parseIds(values.petIds), typeIds }, nowIn(ctx.tz).date);
  });
  refresh();
  return ok;
});

export const deleteGear = audited("deleteGear", async (ids: number[]): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const own = ownGearIds(ctx.family.id, ids);
  if (!own.length) return fail("Eintrag nicht gefunden.");
  getDb().transaction((tx) => {
    tx.delete(tripGearTypes).where(inArray(tripGearTypes.gearId, own)).run();
    tx.delete(tripGear).where(inArray(tripGear.id, own)).run();
  });
  refresh();
  return ok;
});

/** Sammelaktion für markierte Einträge: Reiseart zuordnen oder entfernen, zur Grundausstattung machen, Kategorie setzen. */
export const bulkGear = audited("bulkGear", async (ids: number[], op: "addType" | "removeType" | "always" | "category", value: number): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const fam = ctx.family.id, own = ownGearIds(fam, ids);
  if (!own.length) return fail("Bitte zuerst Einträge markieren.");
  if ((op === "addType" || op === "removeType") && !listTripTypes(fam).some((t) => t.id === value)) return fail("Reiseart nicht gefunden.");
  if (op === "category" && !listTripCategories(fam).some((c) => c.id === value)) return fail("Kategorie nicht gefunden.");
  getDb().transaction((tx) => {
    if (op === "addType") {
      // Grundausstattung ist schon bei jeder Reiseart dabei, dort ändert sich nichts
      const some = tx.select({ id: tripGear.id }).from(tripGear).where(and(inArray(tripGear.id, own), eq(tripGear.always, false))).all();
      for (const g of some) tx.insert(tripGearTypes).values({ gearId: g.id, typeId: value }).onConflictDoNothing().run();
    } else if (op === "removeType") tx.delete(tripGearTypes).where(and(inArray(tripGearTypes.gearId, own), eq(tripGearTypes.typeId, value))).run();
    else if (op === "always") {
      tx.update(tripGear).set({ always: true }).where(inArray(tripGear.id, own)).run();
      tx.delete(tripGearTypes).where(inArray(tripGearTypes.gearId, own)).run();
    } else tx.update(tripGear).set({ categoryId: value }).where(inArray(tripGear.id, own)).run();
  });
  refresh();
  return ok;
});

// ============ Reisearten und Kategorien ============
type Kind = "type" | "category";
const metaTable = (k: Kind) => (k === "type" ? tripTypes : tripCategories);
const metaRows = (fam: number, k: Kind) => (k === "type" ? listTripTypes(fam) : listTripCategories(fam));

export const saveTripMeta = audited("saveTripMeta", async (kind: Kind, fd: FormData): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const fam = ctx.family.id, id = Number(fd.get("id")) || 0, name = str(fd, "name").slice(0, 40), emoji = str(fd, "emoji").slice(0, 8) || null;
  if (!name) return fail("Bitte einen Namen eingeben.");
  const rows = metaRows(fam, kind), t = metaTable(kind);
  if (rows.some((r) => r.id !== id && r.name.toLowerCase() === name.toLowerCase())) return fail("Diesen Namen gibt es schon.");
  if (id) {
    if (!rows.some((r) => r.id === id)) return fail("Nicht gefunden.");
    getDb().update(t).set({ name, emoji }).where(eq(t.id, id)).run();
  } else getDb().insert(t).values({ familyId: fam, name, emoji, sortOrder: nextSort(rows) }).run();
  refresh();
  return ok;
});

/** Einen Platz nach oben oder unten. */
export const moveTripMeta = audited("moveTripMeta", async (kind: Kind, id: number, dir: -1 | 1): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const ids = metaRows(ctx.family.id, kind).map((r) => r.id), i = ids.indexOf(id), j = i + (dir === -1 ? -1 : 1);
  if (i < 0 || j < 0 || j >= ids.length) return ok;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  const t = metaTable(kind);
  getDb().transaction((tx) => ids.forEach((x, n) => tx.update(t).set({ sortOrder: n + 1 }).where(eq(t.id, x)).run()));
  refresh();
  return ok;
});

/** Löschen: Einträge bleiben. Gehörten sie nur zu dieser Reiseart, stehen sie danach unter „Ohne Reiseart“ und werden nie vorgeschlagen. */
export const deleteTripMeta = audited("deleteTripMeta", async (kind: Kind, id: number): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  if (!metaRows(ctx.family.id, kind).some((r) => r.id === id)) return fail("Nicht gefunden.");
  getDb().transaction((tx) => {
    if (kind === "type") {
      tx.delete(tripGearTypes).where(eq(tripGearTypes.typeId, id)).run();
      tx.delete(tripTypes).where(eq(tripTypes.id, id)).run();
    } else {
      tx.update(tripGear).set({ categoryId: null }).where(eq(tripGear.categoryId, id)).run();
      tx.update(tripItems).set({ categoryId: null }).where(eq(tripItems.categoryId, id)).run();
      tx.delete(tripCategories).where(eq(tripCategories.id, id)).run();
    }
  });
  refresh();
  return ok;
});

// ============ Import aus SmartFamilyChecklist ============
export type ImportPreview = {
  total: number;
  types: (OldRef & { to: number })[]; cats: (OldRef & { to: number })[]; persons: (OldRef & { to: number | null })[];
  items: OldItem[]; existing: ExistingGear[];
};
const tooBig = (s: unknown) => typeof s !== "string" || s.length > 4_000_000;
const existingGear = (fam: number): ExistingGear[] => getDb().select({ id: tripGear.id, name: tripGear.name, sourceKey: tripGear.sourceKey }).from(tripGear).where(eq(tripGear.familyId, fam)).all();

/** Datei prüfen und Zuordnung vorschlagen. Es wird noch nichts gespeichert. */
export async function readImport(raw: string): Promise<{ preview: ImportPreview } | { error: string }> {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  if (tooBig(raw)) return fail("Die Datei ist zu groß.");
  const r = parseOldData(raw);
  if ("error" in r) return r;
  const { items, types, cats, persons } = r.data, fam = ctx.family.id;
  const haveTypes = listTripTypes(fam), haveCats = listTripCategories(fam);
  return {
    preview: {
      total: items.length, items, existing: existingGear(fam),
      types: types.map((t) => ({ ...t, to: suggestTarget(t, haveTypes) })), cats: cats.map((c) => ({ ...c, to: suggestTarget(c, haveCats) })),
      // Tiere stehen in der Zuordnung mit negativer Nummer
      persons: persons.map((p) => ({ ...p, to: suggestPerson(p, [...ctx.people, ...listPets(fam).map((x) => ({ id: -x.id, name: x.name, aliases: null }))]) })),
    },
  };
}

/** Übernimmt alles in einem Schritt oder gar nicht. */
export const runImport = audited("runImport", async (raw: string, map: Mapping, replace: boolean): Promise<{ ok: true; added: number } | { error: string }> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  if (tooBig(raw)) return fail("Die Datei ist zu groß.");
  const r = parseOldData(raw);
  if ("error" in r) return r;
  const { data } = r, fam = ctx.family.id;
  const types = listTripTypes(fam), cats = listTripCategories(fam);
  for (const p of data.persons) {
    const to = map?.persons?.[p.id];
    if (to !== 0 && !ctx.people.some((x) => x.id === to) && !listPets(fam).some((x) => -x.id === to)) return fail(`Bitte für „${p.name}“ eine Person oder ein Tier wählen.`);
  }
  const bad = (refs: OldRef[], m: Record<number, number> | undefined, rows: { id: number }[]) => refs.some((x) => m?.[x.id] !== 0 && !rows.some((t) => t.id === m?.[x.id]));
  if (bad(data.types, map?.types, types) || bad(data.cats, map?.cats, cats)) return fail("Die Zuordnung passt nicht mehr. Bitte die Datei noch einmal wählen.");
  const plan = planImport(data, map, existingGear(fam), replace);
  getDb().transaction((tx) => {
    // Nur anlegen, was gebraucht wird; gleicher Name wird nie doppelt angelegt
    const resolver = (table: typeof tripTypes | typeof tripCategories, rows: { id: number; name: string; sortOrder: number }[], refs: OldRef[], m: Record<number, number>) => {
      const made = new Map<number, number>();
      let sort = nextSort(rows);
      return (oldId: number) => {
        if (m[oldId]) return m[oldId];
        const hit = made.get(oldId);
        if (hit) return hit;
        const name = refs.find((x) => x.id === oldId)!.name;
        const id = rows.find((x) => normName(x.name) === normName(name))?.id
          ?? tx.insert(table).values({ familyId: fam, name, emoji: null, sortOrder: sort++, sourceKey: `sfc:${oldId}` }).returning().get().id;
        made.set(oldId, id);
        return id;
      };
    };
    const typeOf = resolver(tripTypes, types, data.types, map.types), catOf = resolver(tripCategories, cats, data.cats, map.cats);
    if (plan.remove.length) {
      tx.delete(tripGearTypes).where(inArray(tripGearTypes.gearId, plan.remove)).run();
      tx.delete(tripGear).where(inArray(tripGear.id, plan.remove)).run();
    }
    for (const it of plan.insert) {
      const id = tx.insert(tripGear).values({
        familyId: fam, name: it.name, categoryId: it.catId === null ? null : catOf(it.catId), scope: it.scope,
        userIds: it.userIds.join(","), petIds: it.petIds.join(","),
        amount: Math.round(it.factor * 100) / 100 || 1, perDay: it.perDay, always: !it.typeIds.length, sourceKey: it.sourceKey,
      }).returning().get().id;
      for (const typeId of new Set(it.typeIds.map(typeOf))) tx.insert(tripGearTypes).values({ gearId: id, typeId }).run();
    }
  });
  refresh();
  return { ok: true, added: plan.insert.length };
});
