"use server";

import { LOCKED } from "@/lib/locked";
import { explain } from "@/lib/errors";
import { audited } from "@/lib/audit";
import { auditOff } from "@/lib/audit-context";
import { revalidatePath } from "next/cache";
import { and, desc, eq, gte, lte } from "drizzle-orm";
import { getDb } from "@/db";
import { itemSymbols, listItems, lists, mealPlan, recipes } from "@/db/schema";
import { isSymbol, symbolKey } from "@/lib/symbols";
import { getContext } from "@/lib/auth";
import { addDays, isDate, weekStart } from "@/lib/dates";
import { cleanCourse, MAX_DISHES } from "@/lib/courses";
import { planCopy, weekShift, type MealRow, type Target } from "@/lib/meal-copy";
import { itemKey } from "@/lib/item-names";
import { newItem } from "@/lib/list-item";
import { splitIngredient, type Ingredient } from "@/lib/ingredients";
import { mergeItems } from "@/lib/shopping-line";
import { MAX_PLAN_ITEMS } from "@/lib/meal-shop";
import { storeImage } from "@/lib/images";
import { syncListSoon } from "@/lib/bring-sync";
import {
  MealieError, clearMealieConfig, mealieConfig, mealieImage, mealieRecipe, mealieRecipeUrl, mealieSearch, mealieTest, saveMealieConfig,
} from "@/lib/mealie";
import { normalizeUrl } from "@/lib/url";
import { safeFetch } from "@/lib/safe-fetch";
import type { Result } from "@/lib/types";
import { extractRecipe } from "@/lib/webrecipe";
import { redirect } from "next/navigation";

const ok = { ok: true } as const;
const fail = (error: string) => ({ error });
const refresh = () => revalidatePath("/", "layout");

async function needLogin() {
  const ctx = await getContext();
  if (!ctx) redirect("/login");
  return ctx;
}
async function needEdit() {
  const ctx = await needLogin();
  return ctx.canEdit ? ctx : null;
}

export type PickItem = {
  kind: "saved" | "mealie" | "web" | "free"; key: string; title: string; emoji: string | null; imageName: string | null; badge: string;
  recipeId?: number; slug?: string; url?: string; mealieId?: string; hasImage?: boolean;
};
export type SearchResult = { saved: PickItem[]; mealie: PickItem[]; mealieState: "off" | "ok" | "error"; mealieError?: string; extra: PickItem[] };
export type Prepared = {
  recipeId: number | null; title: string; emoji: string | null; imageName: string | null; leftover: boolean; sourceUrl: string | null; ingredients: Ingredient[]; extras: Ingredient[]; bought: Ingredient[]; warning?: string;
};

const BADGE = { mealie: "Mealie", web: "Webseite", free: "Eigenes" } as const;
const parse = (json: string): Ingredient[] => {
  try { return JSON.parse(json) as Ingredient[]; } catch { return []; }
};
const toPrepared = (r: typeof recipes.$inferSelect): Prepared => ({
  recipeId: r.id, title: r.title, emoji: r.emoji, imageName: r.imageName, leftover: false, sourceUrl: r.sourceUrl, ingredients: parse(r.ingredientsJson), extras: parse(r.extrasJson), bought: parse(r.boughtJson),
});

export async function pickerSearch(query: string): Promise<SearchResult | { error: string }> {
  const ctx = await needLogin();
  const q = query.trim().slice(0, 300), ql = q.toLowerCase();
  const rows = getDb().select().from(recipes).where(eq(recipes.familyId, ctx.family.id)).orderBy(desc(recipes.id)).all();
  const saved: PickItem[] = rows.filter((r) => !ql || r.title.toLowerCase().includes(ql)).slice(0, 12).map((r) => ({
    kind: "saved", key: `s${r.id}`, title: r.title, emoji: r.emoji, imageName: r.imageName, badge: BADGE[r.source], recipeId: r.id,
  }));
  const isUrl = /^https?:\/\//i.test(q);
  const extra: PickItem[] = [];
  if (isUrl) extra.push({ kind: "web", key: "web", title: q, emoji: "🔗", imageName: null, badge: "Von dieser Webseite übernehmen", url: q });
  else if (q && !rows.some((r) => r.title.toLowerCase() === ql)) extra.push({ kind: "free", key: "free", title: q, emoji: "✏️", imageName: null, badge: "Frei eintragen" });

  const cfg = mealieConfig();
  const out: SearchResult = { saved, mealie: [], mealieState: cfg ? "ok" : "off", extra };
  if (cfg && q.length >= 2 && !isUrl) {
    try {
      const known = new Set(rows.map((r) => r.mealieId));
      out.mealie = (await mealieSearch(cfg, q)).filter((h) => !known.has(h.id)).map((h) => ({
        kind: "mealie", key: `m${h.id}`, title: h.name, emoji: "🍽️", imageName: null, badge: "Mealie", slug: h.slug, mealieId: h.id, hasImage: h.hasImage,
      }));
    } catch (e) {
      out.mealieState = "error";
      out.mealieError = explain(e, "Mealie");
    }
  }
  return out;
}

async function savedDetails(familyId: number, id: number, live: boolean): Promise<Prepared | { error: string }> {
  const db = getDb();
  const r = db.select().from(recipes).where(and(eq(recipes.id, id), eq(recipes.familyId, familyId))).get();
  if (!r) return fail("Rezept nicht gefunden.");
  const cfg = mealieConfig();
  if (live && r.source === "mealie" && r.mealieSlug && cfg) {
    try { // Zutaten frisch aus Mealie holen, falls sie dort geändert wurden
      const m = await mealieRecipe(cfg, r.mealieSlug, r.mealieId ?? undefined);
      auditOff(() => db.update(recipes).set({ ingredientsJson: JSON.stringify(m.ingredients) }).where(eq(recipes.id, id)).run());
      return toPrepared({ ...r, ingredientsJson: JSON.stringify(m.ingredients) });
    } catch (e) { // Zwischenspeicher verwenden
      const cached = toPrepared(r);
      if (cached.ingredients.length === 0) cached.warning = `Die Zutaten konnten gerade nicht aus Mealie geladen werden. ${explain(e, "Mealie")}`;
      return cached;
    }
  }
  return toPrepared(r);
}

type PrepareInput = { kind: string; recipeId?: number; slug?: string; url?: string; title?: string; mealieId?: string; hasImage?: boolean };

async function prepareInner(input: PrepareInput): Promise<Prepared | { error: string }> {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const db = getDb();
  const fam = ctx.family.id;
  try {
    if (input.kind === "leftover") return { recipeId: null, title: "Reste", emoji: "♻️", imageName: null, leftover: true, sourceUrl: null, ingredients: [], extras: [], bought: [] };
    if (input.kind === "saved" && input.recipeId) return await savedDetails(fam, input.recipeId, true);

    if (input.kind === "mealie" && input.slug) {
      const cfg = mealieConfig();
      if (!cfg) return fail("Mealie ist nicht verbunden.");
      if (input.mealieId) {
        const known = db.select().from(recipes).where(and(eq(recipes.familyId, fam), eq(recipes.mealieId, input.mealieId))).get();
        if (known) return await savedDetails(fam, known.id, true);
      }
      let warning: string | undefined;
      let m: Awaited<ReturnType<typeof mealieRecipe>>;
      try {
        m = await mealieRecipe(cfg, input.slug, input.mealieId);
      } catch (e) {
        // Antwortet Mealie bei den Details mit einem Serverfehler, wird das Rezept mit Titel und Bild aus der Suche übernommen.
        const serverSide = e instanceof MealieError && (e.status === 404 || (e.status ?? 0) >= 500);
        if (!serverSide || !input.mealieId || !input.title) throw e;
        warning = `Mealie konnte die Zutaten dieses Rezepts nicht liefern (${explain(e, "Mealie").replace(/\.$/, "")}). Es wurde mit Titel und Bild gespeichert. Beim nächsten Auswählen wird es erneut versucht.`;
        m = { id: input.mealieId, slug: input.slug, name: input.title, hasImage: !!input.hasImage, ingredients: [] };
      }
      const have = db.select().from(recipes).where(and(eq(recipes.familyId, fam), eq(recipes.mealieId, m.id))).get();
      if (have) return await savedDetails(fam, have.id, true);
      let imageName: string | null = null;
      const buf = m.hasImage ? await mealieImage(cfg, m.id) : null;
      if (buf) imageName = await storeImage(buf).catch(() => null);
      const row = db.insert(recipes).values({
        familyId: fam, source: "mealie", title: m.name, emoji: imageName ? null : "🍽️", imageName, sourceUrl: mealieRecipeUrl(cfg, m.slug),
        mealieId: m.id, mealieSlug: m.slug, ingredientsJson: JSON.stringify(m.ingredients),
      }).returning().get();
      return { ...toPrepared(row), warning };
    }

    if (input.kind === "web" && input.url) {
      const first = db.select().from(recipes).where(and(eq(recipes.familyId, fam), eq(recipes.sourceUrl, input.url))).get();
      if (first) return await savedDetails(fam, first.id, false);
      const page = await safeFetch(input.url, { maxBytes: 3_000_000, accept: "text/html,application/xhtml+xml" });
      const w = extractRecipe(page.body.toString("utf8"), page.finalUrl);
      const again = db.select().from(recipes).where(and(eq(recipes.familyId, fam), eq(recipes.sourceUrl, page.finalUrl))).get();
      if (again) return await savedDetails(fam, again.id, false);
      let imageName: string | null = null;
      if (w.imageUrl) {
        try { imageName = await storeImage((await safeFetch(w.imageUrl, { maxBytes: 12_000_000, accept: "image/*" })).body); } catch { /* ohne Bild weiter */ }
      }
      const row = db.insert(recipes).values({
        familyId: fam, source: "web", title: (w.title ?? new URL(page.finalUrl).hostname).slice(0, 120), emoji: imageName ? null : "🍽️", imageName,
        sourceUrl: page.finalUrl, ingredientsJson: JSON.stringify(w.ingredients.map(splitIngredient)),
      }).returning().get();
      return toPrepared(row);
    }

    if (input.kind === "free" && input.title?.trim()) {
      const title = input.title.trim().slice(0, 80);
      const have = db.select().from(recipes).where(and(eq(recipes.familyId, fam), eq(recipes.source, "free"))).all().find((r) => r.title.toLowerCase() === title.toLowerCase());
      if (have) return toPrepared(have);
      return toPrepared(db.insert(recipes).values({ familyId: fam, source: "free", title, emoji: "🍽️" }).returning().get());
    }
  } catch (e) {
    return fail(explain(e, input.kind === "web" ? "Die Webseite" : "Mealie"));
  }
  return fail("Unbekannte Auswahl.");
}

export const pickerPrepare = audited("pickerPrepare", async (input: PrepareInput): Promise<Prepared | { error: string }> => {
  const r = await prepareInner(input);
  if (!("error" in r) && input.kind !== "leftover") refresh(); // neu angelegte Rezepte sofort in der Rezeptliste zeigen
  return r;
});

export async function recipeDetails(recipeId: number): Promise<Prepared | { error: string }> {
  const ctx = await needLogin();
  return savedDetails(ctx.family.id, recipeId, false);
}

/** Zutaten auf eine Liste setzen; Namen, die schon offen auf der Liste stehen, werden übersprungen. */
function pushIngredients(familyId: number, listId: number, items: Ingredient[]) {
  const db = getDb();
  const have = new Set(
    db.select().from(listItems).where(and(eq(listItems.listId, listId), eq(listItems.deleted, false), eq(listItems.checked, false))).all().map((e) => itemKey(e.text, e.spec)),
  );
  const fresh = new Map<string, { id: number; spec: string }>(); // in diesem Durchgang angelegt
  let added = 0, skipped = 0;
  for (const it of items) {
    if (!it.name.trim()) continue;
    const item = newItem(familyId, it.name.trim().slice(0, 80), it.spec.trim().slice(0, 40)), key = itemKey(item.text, item.spec);
    const same = fresh.get(key);
    if (same) { // „Zwiebel“ und „Zwiebeln“ aus zwei Gerichten: Mengen zusammen statt eine zu verlieren
      same.spec = [...new Set([...same.spec.split(", "), ...item.spec.split(", ")].filter(Boolean))].join(", ").slice(0, 40);
      db.update(listItems).set({ spec: same.spec }).where(eq(listItems.id, same.id)).run();
      continue;
    }
    if (have.has(key)) { skipped++; continue; }
    const row = db.insert(listItems).values({ listId, ...item }).returning().get();
    fresh.set(key, { id: row.id, spec: item.spec });
    added++;
  }
  syncListSoon(listId);
  return { added, skipped };
}

function pick(items: Ingredient[], indexes: number[]) {
  const set = new Set(indexes);
  return items.filter((_, i) => set.has(i));
}

/** Listen, auf die aus dem Essensplan eingekauft werden kann: aktiv und nicht versteckt. */
function mealList(familyId: number, listId: number) {
  return getDb().select().from(lists).where(and(eq(lists.id, listId), eq(lists.familyId, familyId), eq(lists.active, true), eq(lists.hidden, false))).get();
}

/**
 * Einkauf zu einem Gericht auf eine Liste setzen: ausgewählte Rezeptzutaten und selbst Eingegebenes.
 * `remember` merkt das Eingegebene beim Gericht (nur mit Bearbeiten-Rechten).
 */
export const addIngredientsToList = audited("addIngredientsToList", async (
  recipeId: number | null, listId: number, indexes: number[], extras: Ingredient[] = [], remember = false,
): Promise<{ ok: true; added: number; skipped: number } | { error: string }> => {
  const ctx = await needLogin();
  const db = getDb();
  if (!mealList(ctx.family.id, listId)) return fail("Liste nicht gefunden.");
  const r = recipeId ? db.select().from(recipes).where(and(eq(recipes.id, recipeId), eq(recipes.familyId, ctx.family.id))).get() : undefined;
  if (recipeId && !r) return fail("Rezept nicht gefunden.");
  const own = mergeItems([], Array.isArray(extras) ? extras : []);
  const items = [...(r ? pick(parse(r.ingredientsJson), indexes) : []), ...own];
  if (!items.length) return fail("Bitte etwas eingeben oder auswählen.");
  const res = pushIngredients(ctx.family.id, listId, items);
  if (r && own.length && ctx.canEdit) {
    db.update(recipes).set({
      boughtJson: JSON.stringify(mergeItems(parse(r.boughtJson), own).slice(-30)),
      ...(remember ? { extrasJson: JSON.stringify(mergeItems(parse(r.extrasJson), own)) } : {}),
    }).where(eq(recipes.id, r.id)).run();
  }
  refresh();
  return { ok: true, ...res };
});

/** Die ausgewählten Sachen für mehrere Gerichte auf einmal auf eine Liste setzen. */
export const addPlanToList = audited("addPlanToList", async (listId: number, items: Ingredient[]): Promise<{ ok: true; added: number; skipped: number } | { error: string }> => {
  const ctx = await needLogin();
  if (!ctx.canEdit || ctx.isDisplay) return fail("Das geht nur für Eltern am eigenen Gerät.");
  if (!mealList(ctx.family.id, listId)) return fail("Liste nicht gefunden.");
  const clean = (Array.isArray(items) ? items : []).slice(0, MAX_PLAN_ITEMS)
    .map((i) => ({ name: String(i?.name ?? "").trim().slice(0, 80), spec: String(i?.spec ?? "").trim().slice(0, 40) })).filter((i) => i.name);
  if (!clean.length) return fail("Bitte etwas auswählen.");
  const res = pushIngredients(ctx.family.id, listId, clean);
  refresh();
  return { ok: true, ...res };
});

/** Eigenes Symbol für eine Sache festlegen; null = wieder automatisch. */
export const setItemSymbol = audited("setItemSymbol", async (name: string, symbol: string | null): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const key = symbolKey(String(name)).slice(0, 80);
  if (!key || (symbol !== null && !isSymbol(symbol))) return fail("Dieses Symbol geht nicht. Bitte ein Emoji oder eine der Zeichnungen wählen.");
  const db = getDb();
  if (symbol === null) db.delete(itemSymbols).where(and(eq(itemSymbols.familyId, ctx.family.id), eq(itemSymbols.name, key))).run();
  else db.insert(itemSymbols).values({ familyId: ctx.family.id, name: key, symbol })
    .onConflictDoUpdate({ target: [itemSymbols.familyId, itemSymbols.name], set: { symbol } }).run();
  refresh();
  return ok;
});

/** Gemerkten Einkauf eines Gerichts ändern. */
export const setRecipeExtras = audited("setRecipeExtras", async (recipeId: number, extras: Ingredient[]): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const where = and(eq(recipes.id, recipeId), eq(recipes.familyId, ctx.family.id));
  if (!getDb().select().from(recipes).where(where).get()) return fail("Rezept nicht gefunden.");
  getDb().update(recipes).set({ extrasJson: JSON.stringify(mergeItems([], extras)) }).where(where).run();
  refresh();
  return ok;
});

/** Namen zum Antippen: was schon auf Listen stand (ohne versteckte), Zutaten und Gemerktes; Häufiges zuerst. */
export async function shoppingSuggestions(): Promise<string[]> {
  const ctx = await needLogin();
  const db = getDb();
  const seen = new Map<string, { name: string; n: number }>();
  const add = (name: string, weight: number) => {
    const key = name.trim().toLowerCase();
    if (!key) return;
    const e = seen.get(key);
    if (e) e.n += weight;
    else seen.set(key, { name: name.trim(), n: weight });
  };
  const rows = db.select({ text: listItems.text }).from(listItems).innerJoin(lists, eq(listItems.listId, lists.id))
    .where(and(eq(lists.familyId, ctx.family.id), eq(lists.hidden, false))).orderBy(desc(listItems.id)).limit(2000).all();
  for (const r of rows) add(r.text, 3);
  for (const r of db.select().from(recipes).where(eq(recipes.familyId, ctx.family.id)).all()) {
    for (const i of [...parse(r.ingredientsJson), ...parse(r.extrasJson)]) add(i.name, 1);
  }
  return [...seen.values()].sort((a, b) => b.n - a.n).slice(0, 500).map((e) => e.name);
}

export const saveMeal = audited("saveMeal", async (input: {
  date: string; slot: string; recipeId: number | null; leftover: boolean;
  course?: string; mealId?: number; // mealId: dieses Gericht ersetzen, sonst kommt ein Gericht dazu
}): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const db = getDb();
  if (!isDate(input.date) || !["breakfast", "lunch", "dinner"].includes(input.slot)) return fail("Ungültiger Tag oder Mahlzeit.");
  const slot = input.slot as "breakfast" | "lunch" | "dinner";
  const r = input.recipeId ? db.select().from(recipes).where(and(eq(recipes.id, input.recipeId), eq(recipes.familyId, ctx.family.id))).get() : undefined;
  if (!r && !input.leftover) return fail("Bitte ein Gericht wählen.");
  const inSlot = db.select().from(mealPlan).where(and(eq(mealPlan.familyId, ctx.family.id), eq(mealPlan.date, input.date), eq(mealPlan.slot, slot))).all();
  const old = input.mealId ? inSlot.find((m) => m.id === input.mealId) : undefined;
  if (input.mealId && !old) return fail("Dieses Gericht gibt es nicht mehr. Bitte neu öffnen.");
  if (!old && inSlot.length >= MAX_DISHES) return fail(`Mehr als ${MAX_DISHES} Gerichte je Mahlzeit gehen nicht.`);
  const values = {
    familyId: ctx.family.id, date: input.date, slot, recipeId: r?.id ?? null, title: r?.title ?? "Reste", emoji: r ? r.emoji : "♻️", leftover: !r,
    course: cleanCourse(input.course ?? old?.course),
  };
  if (old) db.update(mealPlan).set(values).where(eq(mealPlan.id, old.id)).run();
  else db.insert(mealPlan).values(values).run();
  refresh();
  return ok;
});

const SLOT_KEYS = ["breakfast", "lunch", "dinner"] as const;
type SlotKey = (typeof SLOT_KEYS)[number];
const isSlot = (s: unknown): s is SlotKey => SLOT_KEYS.includes(s as SlotKey);

/** Einzelne Mahlzeit, ganzen Tag oder ganze Woche kopieren. Belegte Ziele werden übersprungen, außer overwrite ist gesetzt. */
export const copyMeals = audited("copyMeals", async (input: {
  mode: "meal" | "day" | "week"; fromDate: string; fromSlot?: string; toDate: string; toSlot?: string; slots?: string[]; overwrite: boolean;
}): Promise<{ ok: true; copied: number; skipped: number; replaced: number } | { error: string }> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const db = getDb(), fam = ctx.family.id;
  const { fromDate, toDate } = input;
  if (!isDate(fromDate) || !isDate(toDate)) return fail("Bitte ein gültiges Datum wählen.");
  const range = (a: string, b: string) => db.select().from(mealPlan).where(and(eq(mealPlan.familyId, fam), gte(mealPlan.date, a), lte(mealPlan.date, b))).all();

  // Tag und Woche: nur die gewählten Mahlzeiten (ohne Angabe alle)
  const wanted: readonly string[] = input.slots ? input.slots.filter(isSlot) : SLOT_KEYS;
  if (input.mode !== "meal" && !wanted.length) return fail("Bitte mindestens eine Mahlzeit wählen.");

  let sources: MealRow[], map: (m: MealRow) => Target | null, target: [string, string];
  if (input.mode === "meal") {
    const from = input.fromSlot, to = input.toSlot ?? input.fromSlot;
    if (!isSlot(from) || !isSlot(to)) return fail("Bitte eine Mahlzeit wählen.");
    if (fromDate === toDate && from === to) return fail("Quelle und Ziel sind dasselbe Essen.");
    sources = range(fromDate, fromDate).filter((m) => m.slot === from);
    map = () => ({ date: toDate, slot: to });
    target = [toDate, toDate];
  } else if (input.mode === "day") {
    if (fromDate === toDate) return fail("Quelle und Ziel sind derselbe Tag.");
    sources = range(fromDate, fromDate);
    map = (m) => ({ date: toDate, slot: m.slot });
    target = [toDate, toDate];
  } else {
    const a = weekStart(fromDate), b = weekStart(toDate);
    if (a === b) return fail("Quelle und Ziel sind dieselbe Woche.");
    sources = range(a, addDays(a, 6));
    const shift = weekShift(fromDate, toDate);
    map = (m) => ({ date: shift(m.date), slot: m.slot });
    target = [b, addDays(b, 6)];
  }
  if (input.mode !== "meal") sources = sources.filter((m) => wanted.includes(m.slot));
  if (!sources.length) return fail("Hier ist nichts zum Kopieren.");
  const plan = planCopy(sources, map, range(...target), input.overwrite);
  db.transaction((tx) => {
    for (const t of plan.clear) tx.delete(mealPlan).where(and(eq(mealPlan.familyId, fam), eq(mealPlan.date, t.date), eq(mealPlan.slot, t.slot as SlotKey))).run();
    for (const m of plan.insert) {
      tx.insert(mealPlan).values({ familyId: fam, date: m.date, slot: m.slot as SlotKey, recipeId: m.recipeId, title: m.title, emoji: m.emoji, leftover: m.leftover, course: m.course }).run();
    }
  });
  refresh();
  return { ok: true, copied: plan.copied, skipped: plan.skipped, replaced: plan.replaced };
});

export const setMealCourse = audited("setMealCourse", async (id: number, course: string): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  getDb().update(mealPlan).set({ course: cleanCourse(course) }).where(and(eq(mealPlan.id, id), eq(mealPlan.familyId, ctx.family.id))).run();
  refresh();
  return ok;
});

export const deleteMeal = audited("deleteMeal", async (id: number): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  getDb().delete(mealPlan).where(and(eq(mealPlan.id, id), eq(mealPlan.familyId, ctx.family.id))).run();
  refresh();
  return ok;
});

export const deleteRecipe = audited("deleteRecipe", async (id: number): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const db = getDb();
  db.transaction((tx) => {
    tx.update(mealPlan).set({ recipeId: null }).where(and(eq(mealPlan.recipeId, id), eq(mealPlan.familyId, ctx.family.id))).run();
    tx.delete(recipes).where(and(eq(recipes.id, id), eq(recipes.familyId, ctx.family.id))).run();
  });
  refresh();
  return ok;
});

export const uploadRecipeImage = audited("uploadRecipeImage", async (id: number, fd: FormData): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const file = fd.get("image");
  if (!(file instanceof File) || file.size === 0) return fail("Bitte ein Bild auswählen.");
  if (file.size > 8_000_000) return fail("Das Bild ist größer als 8 MB.");
  try {
    const name = await storeImage(Buffer.from(await file.arrayBuffer()));
    getDb().update(recipes).set({ imageName: name, emoji: null }).where(and(eq(recipes.id, id), eq(recipes.familyId, ctx.family.id))).run();
  } catch {
    return fail("Das Bild konnte nicht gelesen werden.");
  }
  refresh();
  return ok;
});

export const reloadRecipeImage = audited("reloadRecipeImage", async (id: number): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const db = getDb();
  const r = db.select().from(recipes).where(and(eq(recipes.id, id), eq(recipes.familyId, ctx.family.id))).get();
  if (!r) return fail("Rezept nicht gefunden.");
  try {
    let buf: Buffer | null = null;
    if (r.source === "mealie" && r.mealieId) {
      const cfg = mealieConfig();
      if (!cfg) return fail("Mealie ist nicht verbunden.");
      buf = await mealieImage(cfg, r.mealieId);
    } else if (r.source === "web" && r.sourceUrl) {
      const page = await safeFetch(r.sourceUrl, { maxBytes: 3_000_000, accept: "text/html" });
      const w = extractRecipe(page.body.toString("utf8"), page.finalUrl);
      if (w.imageUrl) buf = (await safeFetch(w.imageUrl, { maxBytes: 12_000_000, accept: "image/*" })).body;
    } else return fail("Eigene Rezepte haben keine Quelle. Bitte ein Bild hochladen.");
    if (!buf) return fail("An der Quelle wurde kein Bild gefunden.");
    const name = await storeImage(buf);
    db.update(recipes).set({ imageName: name, emoji: null }).where(eq(recipes.id, id)).run();
  } catch (e) {
    return fail(explain(e, r.source === "web" ? "Die Webseite" : "Mealie"));
  }
  refresh();
  return ok;
});

// ---------- Mealie einrichten ----------
export const saveMealieSettings = audited("saveMealieSettings", async (fd: FormData): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  if (ctx.user.role !== "admin") return fail("Das darf nur der Admin.");
  const url = normalizeUrl(String(fd.get("url") ?? ""));
  const old = mealieConfig();
  const token = String(fd.get("token") ?? "").trim() || old?.token || "";
  const group = String(fd.get("group") ?? "").trim() || "home";
  if (!url) return fail("Bitte die Adresse von Mealie eintragen, zum Beispiel 192.168.1.20:9925.");
  if (!token) return fail("Bitte den API-Token aus Mealie eintragen.");
  if (!/^[a-z0-9_-]+$/i.test(group)) return fail("Der Gruppenname darf nur Buchstaben, Zahlen und Bindestriche enthalten.");
  let version: string | null = null;
  try {
    version = (await mealieTest({ url, token, group })).version;
  } catch (e) {
    return fail(explain(e, "Mealie"));
  }
  saveMealieConfig({ url, token, group }, version);
  refresh();
  return ok;
});

export const disconnectMealie = audited("disconnectMealie", async (): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  clearMealieConfig();
  refresh();
  return ok;
});

