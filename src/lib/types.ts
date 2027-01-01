export type Result = { ok: true; note?: string; win?: string; cheer?: "small" | "big" } | { error: string; locked?: true };
export type Person = { id: number; name: string; colorKey: string; emoji: string | null; photoName?: string | null; role?: string; login?: boolean };
import type { Ingredient } from "./ingredients";
export type { Ingredient };
export type RecipeInfo = {
  id: number; title: string; emoji: string | null; imageName: string | null; source: "mealie" | "web" | "free"; sourceUrl: string | null; ingredients: Ingredient[]; extras: Ingredient[]; bought: Ingredient[];
  rating: number;
};
export type ListOpt = { id: number; title: string; linked: boolean };
