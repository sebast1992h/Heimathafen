"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, gte, inArray, lte } from "drizzle-orm";
import { getDb } from "@/db";
import { mealPlan, recipes } from "@/db/schema";
import { audited } from "@/lib/audit";
import { getContext } from "@/lib/auth";
import { canSearch, getAiSettings, runSchema, runSearch } from "@/lib/ai";
import { AiError } from "@/lib/ai-provider";
import { normText } from "@/lib/ai-util";
import { addDays, isDate, nowIn } from "@/lib/dates";
import { cleanOptions, cleanPrefs, conflict, freeCells, prefsText, history, isSlotKey, request, SCHEMA, toSuggestions, type Cell, type Suggestion } from "@/lib/meal-suggest";
import { getMealPrefs, getSuggestOptions } from "@/lib/meal-prefs";
import { planItems, type PlanItem } from "@/lib/meal-shop";
import { setSetting } from "@/lib/settings";
import { dishSymbol } from "@/lib/symbols";
import { splitIngredient, type Ingredient } from "@/lib/ingredients";
import { MAX_FOUND, searchInput, searchInstructions, sources, type Found, type Source } from "@/lib/recipe-search";
import { safeFetch } from "@/lib/safe-fetch";
import { extractRecipe } from "@/lib/webrecipe";
import { storeImage } from "@/lib/images";
import { explain } from "@/lib/errors";
import sharp from "sharp";
import type { Result } from "@/lib/types";

const fail = (error: string) => ({ error });

/** Nur Eltern am eigenen Gerät, nie am Wanddisplay. */
async function parent() {
  const ctx = await getContext();
  if (!ctx) redirect("/login");
  return ctx.canEdit && !ctx.isDisplay ? ctx : null;
}
const PARENTS = fail("Das geht nur für Eltern am eigenen Gerät.");
const parse = (json: string): Ingredient[] => {
  try { return JSON.parse(json) as Ingredient[]; } catch { return []; }
};

export const saveMealPrefs = audited("saveMealPrefs", async (fd: FormData): Promise<Result> => {
  if (!(await parent())) return PARENTS;
  setSetting("meal_prefs", JSON.stringify(cleanPrefs(Object.fromEntries(fd))));
  revalidatePath("/", "layout");
  return { ok: true };
});

export type SuggestInput = {
  days: string[]; options: unknown;
  /** Genau dieses Feld mit drei Vorschlägen zur Auswahl */
  single?: Cell;
  /** Ersatz für einzelne Felder: nur diese, ohne die schon gezeigten Gerichte */
  replace?: Cell; exclude?: string[];
};

/** Vorschläge holen. Gespeichert wird nur die letzte Auswahl der Einstellungen. */
export async function suggestMeals(input: SuggestInput): Promise<{ ok: true; items: Suggestion[]; cells: Cell[] } | { error: string }> {
  const ctx = await parent();
  if (!ctx) return PARENTS;
  if (!getAiSettings().on) return fail("Die KI ist nicht eingerichtet.");
  const options = cleanOptions(input.options), prefs = getMealPrefs(), today = nowIn(ctx.tz).date;
  const one = input.single ?? input.replace;
  if (one && (!isDate(one.date) || !isSlotKey(one.slot))) return fail("Ungültiger Tag oder Mahlzeit.");
  const days = (one ? [one.date] : Array.isArray(input.days) ? input.days.filter((d) => isDate(d) && d >= today && d <= addDays(today, 60)) : []).slice(0, 14);
  if (!days.length) return fail("Bitte mindestens einen Tag ab heute wählen.");
  const db = getDb(), family = eq(mealPlan.familyId, ctx.family.id);
  const taken = db.select({ date: mealPlan.date, slot: mealPlan.slot }).from(mealPlan).where(and(family, gte(mealPlan.date, days.reduce((a, b) => (a < b ? a : b))), lte(mealPlan.date, days.reduce((a, b) => (a > b ? a : b))))).all();
  const cells = freeCells(days, one ? [one.slot] : options.slots, taken);
  if (!cells.length) return fail("Dort ist schon alles geplant.");
  const rows = db.select().from(mealPlan).where(and(family, gte(mealPlan.date, addDays(today, -365)))).all();
  const past = history(rows);
  const known = db.select().from(recipes).where(eq(recipes.familyId, ctx.family.id)).all().map((r) => ({ title: r.title, recipeId: r.id, ingredients: parse(r.ingredientsJson), rating: r.rating }));
  const extra = { choices: input.single ? options.ideas : 0, exclude: (Array.isArray(input.exclude) ? input.exclude : []).slice(0, 60).map((t) => String(t).slice(0, 80)) };
  const req = request(options, prefs, past, cells, { ...extra, recipes: known });
  // Beim einzelnen Feld wird nur die Zahl der Ideen gemerkt, der Rest gehört zum Wochenvorschlag
  if (!one) setSetting("meal_suggest_last", JSON.stringify({ ...options, wish: "" }));
  else if (input.single) setSetting("meal_suggest_last", JSON.stringify({ ...getSuggestOptions(), ideas: options.ideas }));
  try {
    const r = await runSchema(SCHEMA, req.system, { text: req.text });
    const items = toSuggestions(r.data, cells, past, known, options, prefs, extra);
    if (!items.length) return fail("Es kam kein passender Vorschlag zurück. Bitte noch einmal versuchen oder die Einstellungen lockern.");
    return { ok: true, items, cells };
  } catch (e) {
    return fail(e instanceof AiError ? e.message : "Der Vorschlag ist fehlgeschlagen.");
  }
}

const MAX_APPLY = 60;

/** Die angehakten Vorschläge eintragen. Belegte Felder bleiben, wie sie sind; neue Gerichte werden zu eigenen Rezepten. */
export const applySuggestions = audited("applySuggestions", async (input: unknown): Promise<{ ok: true; added: number; skipped: number; ids: number[] } | { error: string }> => {
  const ctx = await parent();
  if (!ctx) return PARENTS;
  const items = Array.isArray(input) ? (input as Partial<Suggestion>[]).slice(0, MAX_APPLY) : [];
  if (!items.length) return fail("Nichts ausgewählt.");
  let added = 0, skipped = 0;
  const ids: number[] = [];
  getDb().transaction((tx) => {
    const own = tx.select().from(recipes).where(eq(recipes.familyId, ctx.family.id)).all();
    const done = new Set<string>();
    for (const i of items) {
      const title = String(i?.title ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
      if (!title || !i.date || !isDate(i.date) || !isSlotKey(i.slot)) { skipped++; continue; }
      const key = `${i.date} ${i.slot}`;
      const busy = done.has(key) || tx.select({ id: mealPlan.id }).from(mealPlan).where(and(eq(mealPlan.familyId, ctx.family.id), eq(mealPlan.date, i.date), eq(mealPlan.slot, i.slot))).get();
      if (busy) { skipped++; continue; }
      let r = own.find((x) => x.id === i.recipeId) ?? own.find((x) => normText(x.title) === normText(title));
      if (!r) {
        const ingredients = (Array.isArray(i.ingredients) ? i.ingredients : []).slice(0, 30)
          .map((x) => ({ name: String(x?.name ?? "").trim().slice(0, 60), spec: String(x?.spec ?? "").trim().slice(0, 30) })).filter((x) => x.name);
        r = tx.insert(recipes).values({ familyId: ctx.family.id, source: "free", title, emoji: dishSymbol(title), ingredientsJson: JSON.stringify(ingredients) }).returning().get();
        own.push(r);
      }
      ids.push(tx.insert(mealPlan).values({ familyId: ctx.family.id, date: i.date, slot: i.slot, recipeId: r.id, title: r.title, emoji: r.emoji, leftover: false }).returning().get().id);
      done.add(key);
      added++;
    }
  });
  if (added) revalidatePath("/", "layout");
  return { ok: true, added, skipped, ids };
});

/** Daumen hoch (1), runter (-1) oder zurück (0) für ein Gericht. */
export const rateRecipe = audited("rateRecipe", async (recipeId: number, rating: number): Promise<Result> => {
  const ctx = await parent();
  if (!ctx) return PARENTS;
  if (![1, 0, -1].includes(rating)) return fail("Ungültige Bewertung.");
  const done = getDb().update(recipes).set({ rating }).where(and(eq(recipes.id, Number(recipeId)), eq(recipes.familyId, ctx.family.id))).run();
  if (!done.changes) return fail("Rezept nicht gefunden.");
  revalidatePath("/", "layout");
  return { ok: true };
});

/** Was für mehrere geplante Gerichte gebraucht wird: die genannten Einträge oder alles an den genannten Tagen. */
export async function planShopping(input: { ids?: number[]; days?: string[] }): Promise<{ ok: true; items: PlanItem[]; dishes: number; missing: string[] } | { error: string }> {
  const ctx = await parent();
  if (!ctx) return PARENTS;
  const ids = (Array.isArray(input?.ids) ? input.ids : []).filter(Number.isInteger).slice(0, 100);
  const days = (Array.isArray(input?.days) ? input.days : []).filter(isDate).slice(0, 14);
  if (!ids.length && !days.length) return fail("Nichts geplant.");
  const db = getDb();
  const meals = db.select().from(mealPlan).where(and(eq(mealPlan.familyId, ctx.family.id), ids.length ? inArray(mealPlan.id, ids) : inArray(mealPlan.date, days))).all().filter((m) => !m.leftover);
  const byId = new Map(db.select().from(recipes).where(eq(recipes.familyId, ctx.family.id)).all().map((r) => [r.id, r]));
  const needs = meals.map((m) => {
    const r = m.recipeId ? byId.get(m.recipeId) : undefined;
    return { dish: m.title, ingredients: r ? parse(r.ingredientsJson) : [], extras: r ? parse(r.extrasJson) : [], bought: r ? parse(r.boughtJson) : [] };
  });
  const missing = [...new Set(needs.filter((n) => !n.ingredients.length && !n.extras.length).map((n) => n.dish))];
  return { ok: true, items: planItems(needs), dishes: meals.length, missing };
}

const ownRecipe = (familyId: number, id: number) =>
  getDb().select().from(recipes).where(and(eq(recipes.id, Number(id)), eq(recipes.familyId, familyId))).get();

const readPage = async (url: string) => {
  const page = await safeFetch(url, { maxBytes: 3_000_000, accept: "text/html,application/xhtml+xml" });
  return { url: page.finalUrl, recipe: extractRecipe(page.body.toString("utf8"), page.finalUrl) };
};
const loadImage = async (url: string) => (await safeFetch(url, { maxBytes: 12_000_000, accept: "image/*" })).body;

/** Vorschaubild über den eigenen Server, damit der Browser keine fremde Seite anfragt. */
async function thumb(url: string | null): Promise<string | null> {
  if (!url) return null;
  try {
    const out = await sharp(await loadImage(url), { failOn: "none", limitInputPixels: 40_000_000 }).rotate().resize({ width: 160, height: 160, fit: "cover" }).webp({ quality: 70 }).toBuffer();
    return `data:image/webp;base64,${out.toString("base64")}`;
  } catch {
    return null;
  }
}

/** Nur Seiten, die sich lesen lassen und Zutaten nennen. Sonst der Grund, warum nicht. */
async function check(source: Source): Promise<Found | "unreachable" | "unreadable"> {
  try {
    const { url, recipe } = await readPage(source.url);
    if (!recipe.ingredients.length) return "unreadable";
    const title = (recipe.title ?? source.title ?? "").slice(0, 120) || new URL(url).hostname;
    return {
      url, title, site: new URL(url).hostname.replace(/^www\./, ""), ingredients: recipe.ingredients.length,
      image: recipe.imageUrl, warning: conflict(title, recipe.ingredients.map(splitIngredient), getMealPrefs()),
    };
  } catch {
    return "unreachable";
  }
}

/** Warum nichts übrig blieb, damit man es melden und nachbessern kann. */
function nothing(found: Source[], checked: (Found | "unreachable" | "unreadable")[]) {
  if (!found.length) return "Die Suche hat keine Internetadresse geliefert. Bitte noch einmal versuchen.";
  const count = (k: string) => checked.filter((c) => c === k).length;
  const sites = [...new Set(found.map((f) => { try { return new URL(f.url).hostname.replace(/^www\./, ""); } catch { return "?"; } }))].slice(0, 4).join(", ");
  return `Keine Zutaten lesbar: ${found.length} Seiten genannt (${sites}), ${count("unreachable")} nicht abrufbar, ${count("unreadable")} ohne Zutatenliste. Du kannst eine Webadresse auch selbst beim Gericht eingeben.`;
}

/** Rezeptseiten zu einem Gericht im Web suchen. Gespeichert wird erst mit attachRecipe. */
export async function findRecipes(recipeId: number): Promise<{ ok: true; items: Found[] } | { error: string }> {
  const ctx = await parent();
  if (!ctx) return PARENTS;
  if (!canSearch()) return fail("Die Rezeptsuche ist nicht eingeschaltet.");
  const r = ownRecipe(ctx.family.id, recipeId);
  if (!r) return fail("Rezept nicht gefunden.");
  try {
    const raw = await runSearch(searchInstructions, searchInput(r.title, prefsText(getMealPrefs())));
    const named = sources(raw);
    const checked = await Promise.all(named.map(check));
    const seen = new Set<string>([r.sourceUrl ?? ""]);
    const items = checked.filter((f): f is Found => typeof f !== "string" && !seen.has(f.url) && !!seen.add(f.url)).slice(0, MAX_FOUND);
    if (!items.length) return fail(nothing(named, checked));
    return { ok: true, items: await Promise.all(items.map(async (i) => ({ ...i, image: await thumb(i.image) }))) };
  } catch (e) {
    return fail(e instanceof AiError ? e.message : "Die Suche ist fehlgeschlagen.");
  }
}

/** Gefundene Seite am Gericht merken: Link, Zutaten und Bild. Der Name des Gerichts bleibt. */
export const attachRecipe = audited("attachRecipe", async (recipeId: number, url: string): Promise<Result> => {
  const ctx = await parent();
  if (!ctx) return PARENTS;
  const r = ownRecipe(ctx.family.id, recipeId);
  if (!r) return fail("Rezept nicht gefunden.");
  if (r.source === "mealie") return fail("Dieses Rezept kommt aus Mealie und hat dort schon seinen Link.");
  try {
    const page = await readPage(String(url).slice(0, 500));
    if (!page.recipe.ingredients.length) return fail("Auf dieser Seite wurden keine Zutaten gefunden.");
    const other = getDb().select().from(recipes).where(and(eq(recipes.familyId, ctx.family.id), eq(recipes.sourceUrl, page.url))).get();
    if (other && other.id !== r.id) return fail(`Diese Seite gehört schon zu „${other.title}“.`);
    let imageName = r.imageName;
    if (page.recipe.imageUrl) {
      try { imageName = await storeImage(await loadImage(page.recipe.imageUrl)); } catch { /* ohne Bild weiter */ }
    }
    getDb().update(recipes).set({
      source: "web", sourceUrl: page.url, imageName, emoji: imageName ? null : r.emoji, ingredientsJson: JSON.stringify(page.recipe.ingredients.map(splitIngredient)),
    }).where(eq(recipes.id, r.id)).run();
  } catch (e) {
    return fail(explain(e, "Die Webseite"));
  }
  revalidatePath("/", "layout");
  return { ok: true };
});
