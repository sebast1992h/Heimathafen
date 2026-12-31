"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { careAreas, careMoments, carePeople, careReviews, careViews } from "@/db/schema";
import { getContext } from "@/lib/auth";
import { sendNote } from "@/app/note-actions";
import { careReviewOf, careState, mayCare } from "@/lib/care";
import { ANSWER_MAX, CARE, cleanWho, complete, idsOf, MAX_MIN, MOMENT_MAX, monthOf, oneLine, OTHER, parseHours, suggestion, TEMPLATES, type Values } from "@/lib/care-core";
import { nowIn } from "@/lib/dates";
import { notify } from "@/lib/push";
import { setSetting } from "@/lib/settings";
import type { Result } from "@/lib/types";

// Nichts hiervon steht im Verlauf: Den sehen Eltern auch am entsperrten Wanddisplay, und die Einschätzungen bleiben verdeckt.
const ok = { ok: true } as const;
const fail = (error: string) => ({ error });
const refresh = () => revalidatePath("/alltag");
const DENIED = fail("Das geht nur für Eltern am eigenen Gerät.");
const EARLY = fail("Das geht erst, wenn alle ihre Einschätzung fertig haben.");

async function need() {
  const ctx = await getContext();
  if (!ctx) redirect("/login");
  return mayCare(ctx) ? ctx : null;
}
/** Kontext und Stand, aber nur für Beteiligte. */
async function member() {
  const ctx = await need();
  if (!ctx) return null;
  const state = careState(ctx);
  return state.people.some((p) => p.id === ctx.user.id) ? { ctx, state } : null;
}

function readValues(raw: Values, ids: number[]): Values | null {
  const thinkWho = cleanWho(raw.thinkWho, ids), doWho = cleanWho(raw.doWho, ids);
  const min = (n: unknown) => { const v = Math.round(Number(n)); return Number.isFinite(v) && v >= 0 && v <= MAX_MIN ? v : null; };
  const thinkMin = min(raw.thinkMin), doMin = min(raw.doMin);
  if (thinkWho === null || doWho === null || thinkMin === null || doMin === null) return null;
  return { thinkWho, thinkMin: thinkWho === OTHER ? 0 : thinkMin, doWho, doMin: doWho === OTHER ? 0 : doMin };
}

/** Neue Runde: Bereiche und Beteiligte festlegen. Bisherige Einschätzungen entfallen, der gemeinsame Stand bleibt bis zur neuen Einigung. */
export async function startCareRound(fd: FormData): Promise<Result> {
  const ctx = await need();
  if (!ctx) return DENIED;
  const state = careState(ctx);
  if (state.people.length && !state.people.some((p) => p.id === ctx.user.id)) return fail("Diese Runde läuft ohne dich.");
  const adults = ctx.people.filter((p) => p.role !== "child").map((p) => p.id);
  const picked = adults.length > 2 ? adults.filter((id) => fd.getAll("personId").map(Number).includes(id)) : adults;
  if (!picked.includes(ctx.user.id)) return fail("Du selbst musst dabei sein.");
  const keep = state.areas.filter((a) => fd.getAll("areaId").map(Number).includes(a.id));
  const used = new Set(state.areas.map((a) => a.key));
  const fresh = TEMPLATES.filter((t) => fd.getAll("key").includes(t.key) && !used.has(t.key)).map((t) => ({ key: t.key as string | null, title: t.title, emoji: t.emoji as string | null }));
  const own = String(fd.get("own") ?? "").split(/[\n,;]/).map((s) => s.trim().slice(0, 60)).filter(Boolean).map((title) => ({ key: null, title, emoji: null }));
  const add = [...fresh, ...own];
  if (!keep.length && !add.length) return fail("Bitte mindestens einen Bereich wählen.");
  if (keep.length + add.length > 40) return fail("Höchstens 40 Bereiche.");
  const work = new Map(state.people.map((p) => [p.id, p.workMin]));
  getDb().transaction((tx) => {
    const old = state.areas.map((a) => a.id), gone = old.filter((id) => !keep.some((a) => a.id === id));
    if (old.length) tx.delete(careViews).where(inArray(careViews.areaId, old)).run();
    if (gone.length) tx.delete(careAreas).where(inArray(careAreas.id, gone)).run();
    tx.update(careAreas).set({ agreedAt: null }).where(eq(careAreas.familyId, ctx.family.id)).run();
    const last = Math.max(0, ...keep.map((a) => a.sortOrder));
    if (add.length) tx.insert(careAreas).values(add.map((a, i) => ({ ...a, familyId: ctx.family.id, sortOrder: last + i + 1 }))).run();
    tx.delete(carePeople).where(eq(carePeople.familyId, ctx.family.id)).run();
    tx.insert(carePeople).values(picked.map((userId) => ({ userId, familyId: ctx.family.id, workMin: work.get(userId) ?? null }))).run();
  });
  refresh();
  return ok;
}

export async function saveCareView(areaId: number, raw: Values): Promise<Result> {
  const m = await member();
  if (!m) return DENIED;
  const { ctx, state } = m;
  if (state.revealed || state.people.find((p) => p.id === ctx.user.id)!.ready) return fail("Deine Einschätzung ist schon abgeschlossen.");
  const area = state.areas.find((a) => a.id === Number(areaId));
  if (!area) return fail("Diesen Bereich gibt es nicht mehr. Bitte lade die Seite neu.");
  const v = readValues(raw, state.people.map((p) => p.id));
  if (!v) return fail("Bitte prüfe die Angaben.");
  getDb().insert(careViews).values({ areaId: area.id, userId: ctx.user.id, ...v }).onConflictDoUpdate({ target: [careViews.areaId, careViews.userId], set: v }).run();
  refresh();
  return ok;
}

/** Eigene Einschätzung abschließen. Sind alle fertig, wird aufgedeckt. */
export async function finishCareView(hours: string): Promise<Result> {
  const m = await member();
  if (!m) return DENIED;
  const { ctx, state } = m;
  const workMin = parseHours(String(hours ?? ""));
  if (workMin === undefined) return fail("Bitte die Arbeitszeit in Stunden pro Woche eintragen, zum Beispiel 38,5.");
  if (state.revealed) return fail("Es ist schon aufgedeckt.");
  const open = state.areas.filter((a) => !complete(state.mine.find((v) => v.areaId === a.id)));
  if (open.length) return fail(`Hier fehlt noch etwas: ${open.map((a) => a.title).join(", ")}.`);
  getDb().update(carePeople).set({ workMin, readyAt: Date.now() }).where(eq(carePeople.userId, ctx.user.id)).run();
  const now = careState(ctx);
  // Allein gibt es nichts zu vergleichen: die eigene Einschätzung ist gleich der gemeinsame Stand
  if (now.revealed && now.people.filter((p) => p.email).length === 1) agreeSame(now);
  refresh();
  const others = now.people.filter((p) => p.email && p.id !== ctx.user.id && (now.revealed || !p.ready));
  await notify(others.map((p) => ({
    familyId: ctx.family.id, userId: p.id, kind: "care", title: `${CARE.emoji} ${CARE.name}`,
    body: now.revealed ? "Alle sind fertig. Jetzt könnt ihr gemeinsam aufdecken." : `${ctx.user.name} ist fertig. Jetzt fehlt noch deine Einschätzung.`,
    url: "/alltag", dedupeKey: `care:${p.id}:${Date.now()}`,
  }))).catch(() => {});
  return ok;
}

/** Noch einmal ändern, solange nicht aufgedeckt ist. */
export async function reopenCareView(): Promise<Result> {
  const m = await member();
  if (!m) return DENIED;
  if (m.state.revealed) return fail("Es ist schon aufgedeckt.");
  getDb().update(carePeople).set({ readyAt: null }).where(eq(carePeople.userId, m.ctx.user.id)).run();
  refresh();
  return ok;
}

function agreeSame(state: ReturnType<typeof careState>) {
  const db = getDb();
  const voters = state.people.filter((p) => p.email).length;
  for (const a of state.areas.filter((x) => x.agreedAt === null)) {
    const views = state.views.filter((v) => v.areaId === a.id), s = views.length === voters ? suggestion(views) : null;
    if (s) db.update(careAreas).set({ ...s, agreedAt: Date.now() }).where(eq(careAreas.id, a.id)).run();
  }
}
/** Alle Bereiche übernehmen, bei denen dieselben Personen genannt sind. */
export async function acceptCareSame(): Promise<Result> {
  const m = await member();
  if (!m) return DENIED;
  if (!m.state.revealed) return EARLY;
  agreeSame(m.state);
  refresh();
  return ok;
}

/** Gemeinsamen Stand festhalten oder einen Bereich ergänzen. */
export async function saveCareArea(fd: FormData): Promise<Result> {
  const m = await member();
  if (!m) return DENIED;
  const { ctx, state } = m;
  if (!state.revealed) return EARLY;
  const title = String(fd.get("title") ?? "").trim().slice(0, 60), emoji = String(fd.get("emoji") ?? "").trim() || null;
  if (!title) return fail("Bitte einen Namen eintragen.");
  const v = readValues({ thinkWho: String(fd.get("thinkWho") ?? ""), thinkMin: Number(fd.get("thinkMin")), doWho: String(fd.get("doWho") ?? ""), doMin: Number(fd.get("doMin")) }, state.people.map((p) => p.id));
  if (!v || !complete(v)) return fail("Bitte bei Denken und Machen angeben, wer und wie viel.");
  const set = { title, emoji, ...v, agreedAt: Date.now() }, id = Number(fd.get("id")) || null;
  if (id) {
    if (!state.areas.some((a) => a.id === id)) return fail("Diesen Bereich gibt es nicht mehr.");
    getDb().update(careAreas).set(set).where(eq(careAreas.id, id)).run();
  } else {
    if (state.areas.length >= 40) return fail("Höchstens 40 Bereiche.");
    getDb().insert(careAreas).values({ ...set, familyId: ctx.family.id, sortOrder: Math.max(0, ...state.areas.map((a) => a.sortOrder)) + 1 }).run();
  }
  refresh();
  return ok;
}

export async function deleteCareArea(id: number): Promise<Result> {
  const m = await member();
  if (!m) return DENIED;
  if (!m.state.revealed) return EARLY;
  getDb().transaction((tx) => {
    if (!tx.delete(careAreas).where(and(eq(careAreas.id, Number(id)), eq(careAreas.familyId, m.ctx.family.id))).run().changes) return;
    tx.delete(careViews).where(eq(careViews.areaId, Number(id))).run();
  });
  refresh();
  return ok;
}

/** Eigene Erwerbsarbeit ändern. Für Beteiligte ohne eigenes Konto trägt sie jemand anderes ein. */
export async function saveCareWork(fd: FormData): Promise<Result> {
  const m = await member();
  if (!m) return DENIED;
  const p = m.state.people.find((x) => x.id === Number(fd.get("userId")));
  if (!p || (p.id !== m.ctx.user.id && p.email)) return fail("Die Arbeitszeit trägt jeder für sich selbst ein.");
  const workMin = parseHours(String(fd.get("hours") ?? ""));
  if (workMin === undefined) return fail("Bitte Stunden pro Woche eintragen, zum Beispiel 38,5.");
  getDb().update(carePeople).set({ workMin }).where(eq(carePeople.userId, p.id)).run();
  refresh();
  return ok;
}

// ---------- Momente, Danke, Monatsrückblick ----------
export async function addCareMoment(fd: FormData): Promise<Result> {
  const m = await member();
  if (!m) return DENIED;
  const { ctx, state } = m;
  const who = state.people.find((p) => p.id === Number(fd.get("forId"))), text = oneLine(fd.get("text"), MOMENT_MAX);
  if (!who) return fail("Bitte wählen, wer es getan hat.");
  if (!text) return fail("Bitte kurz schreiben, was es war.");
  const id = getDb().insert(careMoments).values({ familyId: ctx.family.id, byId: ctx.user.id, forId: who.id, text, day: nowIn(ctx.tz).date }).returning().get().id;
  refresh();
  // Nur wer gesehen wurde, bekommt eine Meldung. Eigenes meldet niemandem etwas, sonst klingt es wie eine Rechnung.
  if (who.id !== ctx.user.id && who.email)
    await notify([{ familyId: ctx.family.id, userId: who.id, kind: "care", title: `${CARE.emoji} ${CARE.name}`, body: `${ctx.user.name} hat gesehen, was du getan hast.`, url: "/alltag", dedupeKey: `care-moment:${id}` }]).catch(() => {});
  return ok;
}

/** Löschen darf, wer den Moment festgehalten hat oder um wen es geht. */
export async function deleteCareMoment(id: number): Promise<Result> {
  const m = await member();
  if (!m) return DENIED;
  const row = getDb().select().from(careMoments).where(and(eq(careMoments.id, Number(id)), eq(careMoments.familyId, m.ctx.family.id))).get();
  if (row && row.byId !== m.ctx.user.id && row.forId !== m.ctx.user.id) return fail("Diesen Moment kannst du nicht löschen.");
  if (row) getDb().delete(careMoments).where(eq(careMoments.id, row.id)).run();
  refresh();
  return ok;
}

/** Danke sagen: ein Zettel in der Familienpost. Zwischen Eltern erscheint er nur auf dem Handy. */
export async function thankCare(fd: FormData): Promise<Result> {
  const m = await member();
  if (!m) return DENIED;
  const { ctx, state } = m, toId = Number(fd.get("toId"));
  if (toId === ctx.user.id || !state.people.some((p) => p.id === toId)) return fail("Bitte wählen, wem du danken möchtest.");
  const note = new FormData();
  note.set("toId", String(toId));
  note.set("text", String(fd.get("text") ?? ""));
  const r = await sendNote(note);
  if ("error" in r) return r;
  const moment = Number(fd.get("momentId")) || 0;
  const row = moment ? getDb().select().from(careMoments).where(and(eq(careMoments.id, moment), eq(careMoments.familyId, ctx.family.id), eq(careMoments.forId, toId))).get() : undefined;
  if (row) getDb().update(careMoments).set({ thankedBy: [...new Set([...idsOf(row.thankedBy, ctx.people.map((p) => p.id)), ctx.user.id])].join(",") }).where(eq(careMoments.id, row.id)).run();
  refresh();
  return ok;
}

export async function saveCareReview(fd: FormData): Promise<Result> {
  const m = await member();
  if (!m) return DENIED;
  const { ctx, state } = m;
  if (!state.revealed) return EARLY;
  const month = monthOf(nowIn(ctx.tz).date), before = careReviewOf(ctx.family.id, state.people, ctx.user.id, month);
  if (before.mine && !before.missing.length) return fail("Der Rückblick ist schon aufgedeckt.");
  const picked = fd.getAll("areaId").map(Number);
  const set = { seen: String(fd.get("seen") ?? "").trim().slice(0, ANSWER_MAX), much: String(fd.get("much") ?? "").trim().slice(0, ANSWER_MAX), areaIds: state.areas.filter((a) => picked.includes(a.id)).map((a) => a.id).join(",") };
  getDb().insert(careReviews).values({ ...set, familyId: ctx.family.id, userId: ctx.user.id, month }).onConflictDoUpdate({ target: [careReviews.userId, careReviews.month], set }).run();
  refresh();
  if (before.mine) return ok; // nur geändert, nicht noch einmal melden
  const missing = careReviewOf(ctx.family.id, state.people, ctx.user.id, month).missing;
  const to = missing.length ? missing : state.people.filter((p) => p.email && p.id !== ctx.user.id).map((p) => p.id);
  await notify(to.map((userId) => ({
    familyId: ctx.family.id, userId, kind: "care", title: `${CARE.emoji} ${CARE.name}`,
    body: missing.length ? `${ctx.user.name} hat den Monatsrückblick ausgefüllt. Jetzt fehlst noch du.` : "Euer Monatsrückblick ist komplett. Schaut ihn euch zusammen an.",
    url: "/alltag", dedupeKey: `care-reviewed:${month}:${ctx.user.id}:${userId}`,
  }))).catch(() => {});
  return ok;
}

export async function setCareReminder(on: boolean): Promise<Result> {
  if (!(await member())) return DENIED;
  setSetting("care_review_remind", on ? "1" : "0");
  refresh();
  return ok;
}
