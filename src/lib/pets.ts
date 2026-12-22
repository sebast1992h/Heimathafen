import fs from "node:fs";
import path from "node:path";
import { and, asc, eq, gte, inArray, lte } from "drizzle-orm";
import { getDb } from "@/db";
import { absences, petHealth, petLogs, petMeds, pets, type Pet } from "@/db/schema";
import { DATA_DIR } from "@/db";
import { medActiveOn, parseTimes, type Absence } from "./pet-core";

export const listPets = (familyId: number, withArchived = false): Pet[] =>
  getDb().select().from(pets).where(withArchived ? eq(pets.familyId, familyId) : and(eq(pets.familyId, familyId), eq(pets.active, true))).orderBy(asc(pets.name)).all();

export const getPet = (familyId: number, id: number): Pet | undefined =>
  getDb().select().from(pets).where(and(eq(pets.id, id), eq(pets.familyId, familyId))).get();

export const getAbsences = (familyId: number): Absence[] =>
  getDb().select().from(absences).where(eq(absences.familyId, familyId)).all();

export const petDocDir = () => path.join(DATA_DIR, "pet-docs");
export function writePetDoc(file: string, buf: Buffer) {
  if (!/^[a-f0-9]{24}\.(jpg|png|webp|pdf)$/.test(file)) throw new Error("ungültiger Dateiname");
  fs.mkdirSync(/*turbopackIgnore: true*/ petDocDir(), { recursive: true });
  fs.writeFileSync(/*turbopackIgnore: true*/ path.join(petDocDir(), file), buf);
}
export function removePetDoc(file: string) {
  if (!/^[a-f0-9]{24}\.(jpg|png|webp|pdf)$/.test(file)) return;
  try { fs.unlinkSync(/*turbopackIgnore: true*/ path.join(petDocDir(), file)); } catch { /* schon weg */ }
}

export type DoseState = { medId: number; petId: number; name: string; dose: string | null; time: string; given: boolean; byUserId: number | null; logId: number | null };

/** Alle Medikamentengaben dieses Tages mit Stand (gegeben oder offen). */
export function dosesOn(petIds: number[], day: string): DoseState[] {
  if (!petIds.length) return [];
  const db = getDb();
  const meds = db.select().from(petMeds).where(inArray(petMeds.petId, petIds)).all().filter((m) => medActiveOn(m, day));
  if (!meds.length) return [];
  const logs = db.select().from(petLogs).where(and(eq(petLogs.day, day), eq(petLogs.kind, "med"), inArray(petLogs.petId, petIds))).all();
  const out: DoseState[] = [];
  for (const m of meds) for (const t of parseTimes(m.times)) {
    const l = logs.find((x) => x.medId === m.id && x.slot === t);
    out.push({ medId: m.id, petId: m.petId, name: m.name, dose: m.dose, time: t, given: !!l, byUserId: l?.userId ?? null, logId: l?.id ?? null });
  }
  return out.sort((a, b) => a.time.localeCompare(b.time));
}

/** Letzte Einträge je Art an einem Tag (neueste zuerst gewinnt). */
export function lastLogsOn(petId: number, day: string): Record<string, { id: number; at: number; userId: number | null }> {
  const rows = getDb().select().from(petLogs).where(and(eq(petLogs.petId, petId), eq(petLogs.day, day))).orderBy(asc(petLogs.at)).all();
  const out: Record<string, { id: number; at: number; userId: number | null }> = {};
  for (const r of rows) if (r.kind !== "med") out[r.kind] = { id: r.id, at: r.at, userId: r.userId };
  return out;
}

export const healthOf = (petId: number) => getDb().select().from(petHealth).where(eq(petHealth.petId, petId)).orderBy(asc(petHealth.dueOn)).all();
export const logsBetween = (petId: number, from: string, to: string) =>
  getDb().select().from(petLogs).where(and(eq(petLogs.petId, petId), gte(petLogs.day, from), lte(petLogs.day, to))).orderBy(asc(petLogs.at)).all();
