import { decrypt, encrypt } from "./secret";
import { deleteSetting, getSetting, setSetting } from "./settings";
import { formatQty, splitIngredient, type Ingredient } from "./ingredients";

export class MealieError extends Error {}
export type MealieConfig = { url: string; token: string; group: string };

export function mealieConfig(): MealieConfig | null {
  const url = getSetting("mealie_url"), tok = getSetting("mealie_token");
  if (!url || !tok) return null;
  try {
    return { url, token: decrypt(tok), group: getSetting("mealie_group") || "home" };
  } catch {
    return null;
  }
}
export function saveMealieConfig(c: MealieConfig) {
  setSetting("mealie_url", c.url);
  setSetting("mealie_token", encrypt(c.token));
  setSetting("mealie_group", c.group);
}
export function clearMealieConfig() {
  for (const k of ["mealie_url", "mealie_token", "mealie_group"]) deleteSetting(k);
}

export { normalizeUrl } from "./url";

async function get(c: MealieConfig, path: string): Promise<any> {
  let r: Response;
  try {
    r = await fetch(c.url + path, { headers: { Authorization: `Bearer ${c.token}`, accept: "application/json" }, signal: AbortSignal.timeout(10_000) });
  } catch {
    throw new MealieError(`Mealie unter ${c.url} ist nicht erreichbar. Adresse und Port prüfen.`);
  }
  if (r.status === 401 || r.status === 403) throw new MealieError("Mealie hat den Token abgelehnt.");
  if (r.status === 404) throw new MealieError("Nicht gefunden.");
  if (!r.ok) throw new MealieError(`Mealie antwortet mit Fehler ${r.status}.`);
  return r.json();
}

/** Prüft Adresse und Token. */
export async function mealieTest(c: MealieConfig): Promise<string> {
  const me = await get(c, "/api/users/self");
  return String(me?.fullName || me?.username || "Mealie");
}

export type MealieHit = { id: string; slug: string; name: string };

export async function mealieSearch(c: MealieConfig, q: string): Promise<MealieHit[]> {
  const j = await get(c, `/api/recipes?search=${encodeURIComponent(q)}&page=1&perPage=12&orderBy=name&orderDirection=asc`);
  return ((j?.items ?? []) as any[]).map((i) => ({ id: String(i.id), slug: String(i.slug), name: String(i.name) }));
}

function ingredientOf(i: any): Ingredient | null {
  const food = i?.food?.name ? String(i.food.name) : "";
  const qty = Number(i?.quantity) > 0 ? formatQty(Number(i.quantity)) : "";
  const unit = String(i?.unit?.abbreviation || i?.unit?.name || "");
  if (food) return { name: food, spec: [qty, unit].filter(Boolean).join(" ") };
  const text = String(i?.display || i?.originalText || i?.note || "").trim();
  return text ? splitIngredient(text) : null;
}

export async function mealieRecipe(c: MealieConfig, slug: string) {
  const j = await get(c, `/api/recipes/${encodeURIComponent(slug)}`);
  return {
    id: String(j.id), slug: String(j.slug), name: String(j.name), hasImage: !!j.image,
    ingredients: ((j.recipeIngredient ?? []) as any[]).map(ingredientOf).filter((x): x is Ingredient => !!x),
  };
}

/** Bild des Rezepts. Die Medien-Adressen brauchen bei Mealie keinen Token. */
export async function mealieImage(c: MealieConfig, id: string): Promise<Buffer | null> {
  try {
    const r = await fetch(`${c.url}/api/media/recipes/${encodeURIComponent(id)}/images/original.webp`, { signal: AbortSignal.timeout(10_000) });
    if (!r.ok) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    return buf.length > 0 && buf.length < 15_000_000 ? buf : null;
  } catch {
    return null;
  }
}

export const mealieRecipeUrl = (c: MealieConfig, slug: string) => `${c.url}/g/${encodeURIComponent(c.group)}/r/${encodeURIComponent(slug)}`;
