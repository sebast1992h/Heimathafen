import type { Ctx } from "./auth";
import { listPets } from "./pets";
import { getDb } from "@/db";
import { tripGear, users } from "@/db/schema";
import { eq } from "drizzle-orm";
import { listBags, listTripTypes } from "./trips";
import type { TripFormOpts } from "@/components/TripForm";
import { nowIn } from "./dates";
import type { Person } from "./types";

type Row = { id: number; name: string; colorKey: string; emoji: string | null; photoName: string | null };
export const personView = (p: Row): Person => ({ id: p.id, name: p.name, colorKey: p.colorKey, emoji: p.emoji, photoName: p.photoName });

/** Spalte für alles, was niemandem allein gehört. */
export const FOR_ALL: Person = { id: 0, name: "Für alle", colorKey: "grey", emoji: "👪" };

/** Auswahlmöglichkeiten für das Reiseformular. */
export function tripFormOpts(ctx: Ctx): TripFormOpts {
  const fam = ctx.family.id;
  return {
    types: listTripTypes(fam).map((t) => ({ id: t.id, name: t.name, emoji: t.emoji })),
    bags: listBags(fam).map((b) => ({ id: b.id, name: b.name, emoji: b.emoji, userId: b.userId })),
    today: nowIn(ctx.tz).date, people: ctx.people.map((p) => ({ ...personView(p), role: p.role })), pets: listPets(fam).map((p) => ({ ...personView(p), emoji: p.emoji ?? "🐾" })),
    hasGear: !!getDb().select({ id: tripGear.id }).from(tripGear).where(eq(tripGear.familyId, fam)).get(),
  };
}

/** Alle Personen und Tiere, auch frühere: alte Packlisten sollen Namen und Farben behalten. */
export function everyoneOf(familyId: number): { key: string; p: Person }[] {
  return [
    ...getDb().select().from(users).where(eq(users.familyId, familyId)).all().map((p) => ({ key: `u${p.id}`, p: personView(p) })),
    ...listPets(familyId, true).map((p) => ({ key: `p${p.id}`, p: { ...personView(p), emoji: p.emoji ?? "🐾" } })),
  ];
}
