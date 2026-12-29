import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { choreCategories } from "@/db/schema";

export const listCategories = (familyId: number) =>
  getDb().select().from(choreCategories).where(eq(choreCategories.familyId, familyId)).orderBy(asc(choreCategories.sortOrder), asc(choreCategories.id)).all()
    .map((c) => ({ id: c.id, name: c.name, emoji: c.emoji ?? "" }));
