import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { careAreas, careMoments, carePeople, careReviews, careViews, type CareArea, type CareMoment, type CareReview, type CareView } from "@/db/schema";
import { CARE, monthOf, reviewReminderDue } from "./care-core";
import { isoWeekday } from "./dates";
import { getSetting } from "./settings";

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

export const remindReview = () => getSetting("care_review_remind") === "1";

/** Die neuesten zuerst, nur zwischen den Beteiligten. */
export function careMomentsOf(familyId: number, ids: number[]): CareMoment[] {
  return ids.length ? getDb().select().from(careMoments).where(and(eq(careMoments.familyId, familyId), inArray(careMoments.byId, ids), inArray(careMoments.forId, ids))).orderBy(desc(careMoments.id)).limit(100).all() : [];
}

export type ReviewState = {
  mine: CareReview | null;
  all: CareReview[]; // erst gefüllt, wenn alle mit eigenem Konto geantwortet haben
  missing: number[];
  past: { month: string; reviews: CareReview[] }[]; // frühere Monate, die alle beantwortet haben
};
/** Rückblick des Monats. Fremde Antworten kommen nur heraus, wenn alle fertig sind. */
export function careReviewOf(familyId: number, people: CarePerson[], meId: number, month: string): ReviewState {
  const voters = people.filter((p) => p.email).map((p) => p.id);
  const rows = voters.length ? getDb().select().from(careReviews).where(and(eq(careReviews.familyId, familyId), inArray(careReviews.userId, voters))).orderBy(desc(careReviews.month), asc(careReviews.userId)).all() : [];
  const now = rows.filter((r) => r.month === month), missing = voters.filter((id) => !now.some((r) => r.userId === id));
  const full = [...new Set(rows.map((r) => r.month))].filter((m) => m < month).map((m) => ({ month: m, reviews: rows.filter((r) => r.month === m) })).filter((x) => x.reviews.length === voters.length);
  return { mine: now.find((r) => r.userId === meId) ?? null, all: missing.length ? [] : now, missing, past: full.slice(0, 12) };
}

/** Wer jetzt an den Rückblick erinnert wird: nur mit gemeinsamem Stand und ohne eigene Antwort in diesem Monat. */
export function reviewReminders(familyId: number, everyone: Someone[], today: string, nowMin: number) {
  if (!remindReview() || !reviewReminderDue(today, isoWeekday(today), nowMin)) return [];
  const s = careState({ family: { id: familyId }, user: { id: 0 }, people: everyone }), month = monthOf(today);
  if (!s.revealed || !s.areas.some((a) => a.agreedAt !== null)) return [];
  return careReviewOf(familyId, s.people, 0, month).missing.map((userId) => ({
    userId, kind: "care", title: `${CARE.emoji} ${CARE.name}`, body: "Zeit für euren Monatsrückblick: drei kurze Fragen.", url: "/alltag", dedupeKey: `care-review:${month}:${userId}`,
  }));
}
