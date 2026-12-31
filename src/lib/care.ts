import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { careAreas, carePeople, careViews, type CareArea, type CareView } from "@/db/schema";

type Someone = { id: number; name: string; role: string; email: string | null; colorKey: string; emoji: string | null; photoName: string | null };
export type CarePerson = Someone & { workMin: number | null; ready: boolean };
export type CareState = {
  people: CarePerson[]; // wer mitmacht
  areas: CareArea[];
  mine: CareView[];
  views: CareView[]; // die Einschätzungen aller, erst nach dem Aufdecken gefüllt
  revealed: boolean;
};

/** Nur Eltern am eigenen Gerät. Am Wanddisplay nie, auch nicht nach der PIN. */
export const mayCare = (ctx: { user: { role: string }; isDisplay: boolean }) => ctx.user.role !== "child" && !ctx.isDisplay;

/** Stand der Runde. Fremde Einschätzungen kommen nur heraus, wenn alle mit eigenem Konto fertig sind. */
export function careState(ctx: { family: { id: number }; user: { id: number }; people: Someone[] }): CareState {
  const db = getDb();
  const rows = new Map(db.select().from(carePeople).where(eq(carePeople.familyId, ctx.family.id)).all().map((r) => [r.userId, r]));
  const people = ctx.people.filter((p) => p.role !== "child" && rows.has(p.id)).map((p) => ({ ...p, workMin: rows.get(p.id)!.workMin, ready: rows.get(p.id)!.readyAt !== null }));
  const areas = db.select().from(careAreas).where(eq(careAreas.familyId, ctx.family.id)).orderBy(asc(careAreas.sortOrder), asc(careAreas.id)).all();
  const revealed = people.length > 0 && people.every((p) => p.ready || !p.email);
  const ids = areas.map((a) => a.id), voters = people.filter((p) => p.email).map((p) => p.id);
  const views = ids.length && voters.length
    ? db.select().from(careViews).where(and(inArray(careViews.areaId, ids), inArray(careViews.userId, revealed ? voters : [ctx.user.id]))).all() : [];
  return { people, areas, mine: views.filter((v) => v.userId === ctx.user.id), views: revealed ? views : [], revealed };
}
