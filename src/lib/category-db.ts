import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { itemCategories } from "@/db/schema";
import { guessCategory, isCategory } from "./categories";

const norm = (s: string) => s.trim().toLowerCase();

/** Kategorie für einen Artikel: erst eine von Hand gemerkte, sonst die Stichwort-Erkennung. */
export function categoryFor(familyId: number, name: string): string | null {
  const own = getDb().select().from(itemCategories).where(and(eq(itemCategories.familyId, familyId), eq(itemCategories.name, norm(name)))).get();
  return own && isCategory(own.category) ? own.category : guessCategory(name);
}

export function rememberCategory(familyId: number, name: string, category: string) {
  getDb().insert(itemCategories).values({ familyId, name: norm(name), category })
    .onConflictDoUpdate({ target: [itemCategories.familyId, itemCategories.name], set: { category } }).run();
}
