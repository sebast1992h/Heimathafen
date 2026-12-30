import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { eventRules, type EventRule } from "@/db/schema";

export const listRules = (familyId: number): EventRule[] =>
  getDb().select().from(eventRules).where(eq(eventRules.familyId, familyId)).orderBy(asc(eventRules.id)).all();
