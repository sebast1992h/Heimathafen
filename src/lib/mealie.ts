import { decrypt, encrypt } from "./secret";
import { deleteSetting, getSetting, setSetting } from "./settings";
import { formatQty, splitIngredient, type Ingredient } from "./ingredients";
import { describeMealieError } from "./mealie-error";
import { UserError } from "./errors";

export class MealieError extends UserError {
  constructor(message: string, public status?: number) {
    super(message);
  }
}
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
export const mealieVersion = () => getSetting("mealie_version");
export function saveMealieConfig(c: MealieConfig, version?: string | null) {
  if (version) setSetting("mealie_version", version);
  else deleteSetting("mealie_version");
  setSetting("mealie_url", c.url);
  setSetting("mealie_token", encrypt(c.token));
  setSetting("mealie_group", c.group);
}
export function clearMealieConfig() {
  for (const k of ["mealie_url", "mealie_token", "mealie_group", "mealie_version"]) deleteSetting(k);
}

export { normalizeUrl } from "./url";

async function get(c: MealieConfig, path: string): Promise<any> {
  let r: Response;
  try {
    r = await fetch(c.url + path, { headers: { Authorization: `Bearer ${c.token}`, accept: "application/json" }, signal: AbortSignal.timeout(10_000) });
  } catch {
    throw new MealieError(`Mealie unter ${c.url} ist nicht erreichbar. Adresse und Port prüfen.`);
  }
  if (r.status === 401 || r.status === 403) throw new MealieError("Mealie hat den Token abgelehnt. Bitte in Mealie einen neuen erzeugen und hier eintragen.");
  if (r.status === 404) throw new MealieError("Mealie hat dort nichts gefunden. Bitte die Adresse prüfen.", 404);
  if (!r.ok) {
    const detail = describeMealieError(await r.text().catch(() => ""));
    console.error(`[mealie] GET ${path} -> ${r.status}${detail ? ` (${detail})` : ""}`);
    throw new MealieError(`Mealie antwortet mit Fehler ${r.status}${detail ? ` (${detail})` : ""}.`, r.status);
  }
  try {
    return await r.json();
  } catch {
    throw new MealieError(WRONG);
  }
}
const WRONG = "Unter dieser Adresse antwortet nicht Mealie, wie erwartet. Bitte Adresse und Port prüfen.";

/** Prüft Adresse und Token. Gibt Name und (falls bekannt) die Mealie-Version zurück. */
export async function mealieTest(c: MealieConfig): Promise<{ name: string; version: string | null }> {
  const me = await get(c, "/api/users/self");
  const about = await get(c, "/api/app/about").catch(() => null);
  return { name: String(me?.fullName || me?.username || "Mealie"), version: about?.version ? String(about.version) : null };
}

export type MealieHit = { id: string; slug: string; name: string; hasImage: boolean };

export async function mealieSearch(c: MealieConfig, q: string): Promise<MealieHit[]> {
  const j = await get(c, `/api/recipes?search=${encodeURIComponent(q)}&page=1&perPage=12&orderBy=name&orderDirection=asc`);
  if (!Array.isArray(j?.items)) throw new MealieError(WRONG);
  return (j.items as any[]).map((i) => ({ id: String(i.id), slug: String(i.slug), name: String(i.name), hasImage: !!i.image }));
}

function ingredientOf(i: any): Ingredient | null {
  const food = i?.food?.name ? String(i.food.name) : "";
  const qty = Number(i?.quantity) > 0 ? formatQty(Number(i.quantity)) : "";
  const unit = String(i?.unit?.abbreviation || i?.unit?.name || "");
  if (food) return { name: food, spec: [qty, unit].filter(Boolean).join(" ") };
  const text = String(i?.display || i?.originalText || i?.note || "").trim();
  return text ? splitIngredient(text) : null;
}

/**
 * Rezept samt Zutaten. Antwortet Mealie beim Abruf über den Slug mit einem Serverfehler (kommt bei einzelnen Rezepten vor),
 * wird es noch einmal über die ID versucht. Klappt auch das nicht, wird der erste Fehler weitergegeben.
 */
export async function mealieRecipe(c: MealieConfig, slug: string, id?: string) {
  let j: any;
  try {
    j = await get(c, `/api/recipes/${encodeURIComponent(slug)}`);
  } catch (first) {
    const retry = id && first instanceof MealieError && (first.status === 404 || (first.status ?? 0) >= 500);
    if (!retry) throw first;
    try {
      j = await get(c, `/api/recipes/${encodeURIComponent(id!)}`);
    } catch {
      throw first;
    }
  }
  // Ohne Zutatenliste lieber den Zwischenspeicher behalten, als ihn zu leeren
  if (!j?.id || !j.slug || !Array.isArray(j.recipeIngredient)) throw new MealieError(WRONG);
  return {
    id: String(j.id), slug: String(j.slug), name: String(j.name), hasImage: !!j.image,
    ingredients: (j.recipeIngredient as any[]).map(ingredientOf).filter((x): x is Ingredient => !!x),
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
