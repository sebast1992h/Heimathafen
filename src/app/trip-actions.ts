"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { tripCategories, tripGear, tripGearTypes, tripItems, tripTypes } from "@/db/schema";
import { getContext } from "@/lib/auth";
import { isGroup, isPhase, isScope, isWeatherKey } from "@/lib/trip-core";
import { SPECIES } from "@/lib/pet-core";
import { applySeed, listTripCategories, listTripTypes, nextSort, ownGearIds } from "@/lib/trips";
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
export async function startTemplates(withGear: boolean): Promise<Result> {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  applySeed(ctx.family.id, withGear);
  refresh();
  return ok;
}

/** "1,5" oder "1.5" → 1.5; Unsinn → null */
function parseAmount(s: string): number | null {
  const n = Number(s.replace(",", "."));
  return s && Number.isFinite(n) && n > 0 && n <= 999 ? Math.round(n * 100) / 100 : null;
}

export async function saveGear(fd: FormData): Promise<Result> {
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
    overnight: fd.get("overnight") === "on",
    weather: isWeatherKey(weather) ? weather : null,
  };
  db.transaction((tx) => {
    const gid = id || tx.insert(tripGear).values({ ...values, familyId: fam }).returning().get().id;
    if (id) tx.update(tripGear).set(values).where(eq(tripGear.id, id)).run();
    tx.delete(tripGearTypes).where(eq(tripGearTypes.gearId, gid)).run();
    for (const typeId of new Set(typeIds)) tx.insert(tripGearTypes).values({ gearId: gid, typeId }).run();
  });
  refresh();
  return ok;
}

export async function deleteGear(ids: number[]): Promise<Result> {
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
}

/** Sammelaktion für markierte Einträge: Reiseart zuordnen oder entfernen, zur Grundausstattung machen, Kategorie setzen. */
export async function bulkGear(ids: number[], op: "addType" | "removeType" | "always" | "category", value: number): Promise<Result> {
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
}

// ============ Reisearten und Kategorien ============
type Kind = "type" | "category";
const metaTable = (k: Kind) => (k === "type" ? tripTypes : tripCategories);
const metaRows = (fam: number, k: Kind) => (k === "type" ? listTripTypes(fam) : listTripCategories(fam));

export async function saveTripMeta(kind: Kind, fd: FormData): Promise<Result> {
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
}

/** Einen Platz nach oben oder unten. */
export async function moveTripMeta(kind: Kind, id: number, dir: -1 | 1): Promise<Result> {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const ids = metaRows(ctx.family.id, kind).map((r) => r.id), i = ids.indexOf(id), j = i + (dir === -1 ? -1 : 1);
  if (i < 0 || j < 0 || j >= ids.length) return ok;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  const t = metaTable(kind);
  getDb().transaction((tx) => ids.forEach((x, n) => tx.update(t).set({ sortOrder: n + 1 }).where(eq(t.id, x)).run()));
  refresh();
  return ok;
}

/** Löschen: Einträge bleiben. Gehörten sie nur zu dieser Reiseart, stehen sie danach unter „Ohne Reiseart“ und werden nie vorgeschlagen. */
export async function deleteTripMeta(kind: Kind, id: number): Promise<Result> {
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
}
