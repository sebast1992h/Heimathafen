"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, gte, inArray, lte } from "drizzle-orm";
import { getDb } from "@/db";
import { mealPlan, recipes } from "@/db/schema";
import { audited } from "@/lib/audit";
import { getContext } from "@/lib/auth";
import { getAiSettings, runSchema } from "@/lib/ai";
import { AiError } from "@/lib/ai-provider";
import { normText } from "@/lib/ai-util";
import { addDays, isDate, nowIn } from "@/lib/dates";
import { cleanOptions, cleanPrefs, freeCells, history, isSlotKey, request, SCHEMA, toSuggestions, type Cell, type Suggestion } from "@/lib/meal-suggest";
import { getMealPrefs } from "@/lib/meal-prefs";
import { planItems, type PlanItem } from "@/lib/meal-shop";
import { setSetting } from "@/lib/settings";
import { dishSymbol } from "@/lib/symbols";
import type { Ingredient } from "@/lib/ingredients";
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
  const extra = { choices: input.single ? 3 : 0, exclude: (Array.isArray(input.exclude) ? input.exclude : []).slice(0, 60).map((t) => String(t).slice(0, 80)) };
  const req = request(options, prefs, past, cells, { ...extra, recipes: known });
  if (!one) setSetting("meal_suggest_last", JSON.stringify({ ...options, wish: "" }));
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
