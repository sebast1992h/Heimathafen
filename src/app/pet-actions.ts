"use server";

import { LOCKED } from "@/lib/locked";
import { dueOn } from "@/lib/due";
import { audited } from "@/lib/audit";
import { reopenChore } from "@/lib/chore-done";
import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { absences, choreCompletions, chores, events, petCosts, petDocs, petHealth, petLogs, petMeds, petWeights, pets } from "@/db/schema";
import { getContext } from "@/lib/auth";
import { isColorKey } from "@/lib/colors";
import { isDate, nowIn } from "@/lib/dates";
import { removeImage, storeAvatar } from "@/lib/images";
import { COST_CATEGORIES, KINDS, SPECIES, isKind, nextDue, parseEuro, parseKg, parseTimes, resolveAssignee, speciesOf } from "@/lib/pet-core";
import { getAbsences, getPet, removePetDoc, writePetDoc } from "@/lib/pets";
import { putOnShoppingList } from "@/lib/shopping";
import { dropTraveler } from "@/lib/trips";
import type { Result } from "@/lib/types";
import { toggleChore } from "./actions";

const ok = { ok: true } as const;
const fail = (error: string) => ({ error });
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const opt = (fd: FormData, k: string, max = 200) => str(fd, k).slice(0, max) || null;
const optDate = (fd: FormData, k: string) => (isDate(str(fd, k)) ? str(fd, k) : null);
const refresh = () => revalidatePath("/", "layout");

async function needLogin() {
  const ctx = await getContext();
  if (!ctx) redirect("/login");
  return ctx;
}
async function needEdit() {
  const ctx = await needLogin();
  return ctx.canEdit ? ctx : null;
}
const petOf = (ctx: { family: { id: number } }, id: number) => getPet(ctx.family.id, id);

// ============ Profil ============
export const savePet = audited("savePet", async (fd: FormData): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const db = getDb();
  const id = Number(fd.get("id")) || 0;
  const name = str(fd, "name").slice(0, 40);
  if (!name) return fail("Bitte einen Namen eingeben.");
  const speciesKey = str(fd, "species") in SPECIES ? str(fd, "species") : "other";
  const cur = id ? petOf(ctx, id) : undefined;
  if (id && !cur) return fail("Tier nicht gefunden.");
  let photoName = cur?.photoName ?? null;
  const file = fd.get("photo");
  if (file instanceof File && file.size > 0) {
    if (file.size > 8 * 1024 * 1024) return fail("Das Foto ist größer als 8 MB.");
    try {
      const n = await storeAvatar(Buffer.from(await file.arrayBuffer()));
      if (photoName && photoName !== n) removeImage(photoName);
      photoName = n;
    } catch { return fail("Das Foto konnte nicht gelesen werden. Bitte JPG, PNG oder WebP nehmen."); }
  } else if (fd.get("removePhoto") === "on" && photoName) { removeImage(photoName); photoName = null; }
  const foodDays = Number(fd.get("foodDays")) > 0 ? Math.min(3650, Math.round(Number(fd.get("foodDays")))) : null;
  const color = str(fd, "colorKey");
  const values = {
    name, species: speciesKey, breed: opt(fd, "breed", 60), emoji: str(fd, "emoji") || speciesOf(speciesKey).emoji, colorKey: isColorKey(color) ? color : "peach", photoName,
    birthday: optDate(fd, "birthday"), homeSince: optDate(fd, "homeSince"), chip: opt(fd, "chip", 40), insurance: opt(fd, "insurance", 120),
    vetName: opt(fd, "vetName", 80), vetPhone: opt(fd, "vetPhone", 40), vetAddress: opt(fd, "vetAddress", 160),
    foodItem: opt(fd, "foodItem", 80), foodDays, notes: opt(fd, "notes", 1000), sitterNote: opt(fd, "sitterNote", 1500), sitterContact: opt(fd, "sitterContact", 200),
  };
  if (id) db.update(pets).set(values).where(eq(pets.id, id)).run();
  else db.insert(pets).values({ ...values, familyId: ctx.family.id, foodStartedOn: foodDays ? nowIn(ctx.tz).date : null }).run();
  refresh();
  return ok;
});

export const archivePet = audited("archivePet", async (id: number, archived: boolean): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  if (!petOf(ctx, id)) return fail("Tier nicht gefunden.");
  const db = getDb();
  db.update(pets).set({ active: !archived, passedOn: null }).where(eq(pets.id, id)).run(); // Archivieren und Reaktivieren nehmen die Regenbogenbrücke zurück
  if (archived) db.update(chores).set({ active: false }).where(eq(chores.petId, id)).run(); // keine Aufgaben mehr für ein archiviertes Tier
  if (archived) db.transaction((tx) => dropTraveler(tx, ctx.family.id, { petId: id }, nowIn(ctx.tz).date)); // und nicht mehr auf Packlisten
  refresh();
  return ok;
});

/** Regenbogenbrücke: das Profil bleibt als Erinnerung erhalten, Aufgaben und Erinnerungen enden. */
export const rainbowBridge = audited("rainbowBridge", async (id: number, date: string): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  if (!petOf(ctx, id)) return fail("Tier nicht gefunden.");
  const day = isDate(date) ? date : nowIn(ctx.tz).date;
  const db = getDb();
  db.transaction((tx) => {
    tx.update(pets).set({ active: false, passedOn: day }).where(eq(pets.id, id)).run();
    tx.update(chores).set({ active: false }).where(eq(chores.petId, id)).run();
    tx.update(petMeds).set({ active: false }).where(eq(petMeds.petId, id)).run();
    dropTraveler(tx, ctx.family.id, { petId: id }, nowIn(ctx.tz).date);
  });
  refresh();
  return ok;
});

export const deletePet = audited("deletePet", async (id: number): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const pet = petOf(ctx, id);
  if (!pet) return fail("Tier nicht gefunden.");
  const db = getDb();
  const docs = db.select().from(petDocs).where(eq(petDocs.petId, id)).all();
  db.transaction((tx) => {
    tx.update(chores).set({ active: false, petId: null }).where(eq(chores.petId, id)).run();
    tx.update(events).set({ petId: null }).where(eq(events.petId, id)).run();
    dropTraveler(tx, ctx.family.id, { petId: id }, nowIn(ctx.tz).date);
    for (const t of [petLogs, petHealth, petMeds, petWeights, petCosts, petDocs]) tx.delete(t).where(eq(t.petId, id)).run();
    tx.delete(pets).where(eq(pets.id, id)).run();
  });
  for (const d of docs) removePetDoc(d.file);
  if (pet.photoName) removeImage(pet.photoName);
  refresh();
  return ok;
});

// ============ Pflege-Routinen aus Vorlagen ============
export const addPetTemplates = audited("addPetTemplates", async (fd: FormData): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const pet = petOf(ctx, Number(fd.get("petId")));
  if (!pet) return fail("Tier nicht gefunden.");
  const tpls = speciesOf(pet.species).templates.filter((t) => fd.getAll("tpl").includes(t.key));
  if (!tpls.length) return fail("Bitte mindestens eine Aufgabe wählen.");
  const rotate = [...new Set(fd.getAll("rotate").map(Number).filter((n) => ctx.people.some((p) => p.id === n)))];
  const a = Number(fd.get("assigneeId")) || null;
  const assigneeId = rotate.length ? null : a && ctx.people.some((p) => p.id === a) ? a : null;
  const points = Math.max(0, Math.min(100, Math.round(Number(fd.get("points")) || 0)));
  const needsApproval = fd.get("needsApproval") === "on";
  const today = nowIn(ctx.tz).date;
  const have = new Set(getDb().select({ t: chores.title }).from(chores).where(and(eq(chores.petId, pet.id), eq(chores.active, true))).all().map((c) => c.t));
  let n = 0;
  for (const t of tpls) {
    const title = `${t.title} (${pet.name})`;
    if (have.has(title)) continue;
    getDb().insert(chores).values({
      familyId: ctx.family.id, title, emoji: t.emoji, assigneeId, rotateIds: rotate.join(","), days: t.days, timeOfDay: t.timeOfDay, points, needsApproval,
      startsOn: today, estimateMinutes: t.minutes ?? null, petId: pet.id, petKind: t.kind,
    }).run();
    n++;
  }
  if (!n) return fail("Diese Aufgaben gibt es für das Tier schon.");
  refresh();
  return ok;
});

// ============ Protokoll: gefüttert, Gassi, … ============
export type LogResult = Result | { again: string } | { ask: { task: string; points: number } };
const hhmm = (ms: number, tz: string) => new Intl.DateTimeFormat("de-DE", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(ms));
const SPAN = 4 * 3600_000; // so lange gilt "schon erledigt"

/** Eintragen, dass etwas gemacht wurde. Ist es gerade erst eingetragen, wird nachgefragt (again), außer force.
 *  Erledigt es am Display eine allgemeine Aufgabe mit Punkten, wird gefragt, wer es war (ask), außer die Person ist schon ausgesucht (picked). */
export const logPet = audited("logPet", async (petId: number, kind: string, asUserId?: number, force?: boolean, picked?: boolean): Promise<LogResult> => {
  const ctx = await needLogin();
  const pet = petOf(ctx, petId);
  if (!pet || !pet.active) return fail("Tier nicht gefunden.");
  if (!isKind(kind) || !speciesOf(pet.species).kinds.includes(kind)) return fail("Diese Pflege gibt es für das Tier nicht.");
  const db = getDb();
  const now = Date.now(), today = nowIn(ctx.tz).date;
  const as = asUserId && ctx.people.some((p) => p.id === asUserId) ? asUserId : null;
  const who = as ?? ctx.filterId ?? (ctx.isDisplay ? null : ctx.user.id);
  const last = db.select().from(petLogs).where(and(eq(petLogs.petId, petId), eq(petLogs.kind, kind))).orderBy(desc(petLogs.at)).get();
  if (!force && last && now - last.at < SPAN) {
    const by = ctx.people.find((p) => p.id === last.userId)?.name;
    return { again: `${KINDS[kind].label}: schon um ${hhmm(last.at, ctx.tz)} Uhr${by ? ` von ${by}` : ""} eingetragen.` };
  }
  // Gibt es heute eine offene Aufgabe dazu, wird sie miterledigt (sie trägt dann selbst ins Protokoll ein)
  const hour = Number(nowIn(ctx.tz).time.slice(0, 2)), seg = hour < 11 ? "morning" : hour < 17 ? "day" : "evening";
  const open = openPetChores(ctx.family.id, petId, kind, today);
  const pick = open.find((c) => c.timeOfDay === seg) ?? open[0];
  if (pick && ctx.isDisplay && !(picked && as) && pick.points > 0 && ctx.people.length > 1 && resolveAssignee(pick, today, getAbsences(ctx.family.id)) == null)
    return { ask: { task: `${pick.emoji ?? ""} ${pick.title}`.trim(), points: pick.points } };
  if (pick) {
    const r = await toggleChore(pick.id, today, who ?? undefined); // wer es getippt hat, Punkte gehen an die Zuständigen
    if ("ok" in r) return ok;
  }
  db.insert(petLogs).values({ petId, kind, userId: who, day: today, at: now }).run();
  refresh();
  return ok;
});

function openPetChores(familyId: number, petId: number, kind: string, today: string) {
  const db = getDb();
  const list = db.select().from(chores).where(and(eq(chores.familyId, familyId), eq(chores.petId, petId), eq(chores.petKind, kind), eq(chores.active, true), eq(chores.backlog, false))).all();
  const due = dueOn(list, today, today);
  if (!due.length) return [];
  const done = new Set(db.select({ id: choreCompletions.choreId }).from(choreCompletions).where(and(eq(choreCompletions.date, today), inArray(choreCompletions.choreId, due.map((c) => c.id)))).all().map((r) => r.id));
  return due.filter((c) => !done.has(c.id));
}

export const undoPetLog = audited("undoPetLog", async (logId: number): Promise<Result> => {
  const ctx = await needLogin();
  const l = getDb().select().from(petLogs).where(eq(petLogs.id, logId)).get();
  if (!l || !petOf(ctx, l.petId)) return fail("Eintrag nicht gefunden.");
  if (l.day !== nowIn(ctx.tz).date && !ctx.canEdit) return fail("Ältere Einträge kann nur ein Elternteil ändern.");
  // Hat der Eintrag eine Aufgabe miterledigt, wird auch sie wieder offen und die Punkte gehen zurück
  const db = getDb();
  const linked = db.select({ c: choreCompletions, title: chores.title, needsApproval: chores.needsApproval }).from(choreCompletions).innerJoin(chores, eq(choreCompletions.choreId, chores.id))
    .where(and(eq(chores.familyId, ctx.family.id), eq(chores.petId, l.petId), eq(chores.petKind, l.kind), eq(choreCompletions.date, l.day))).all()
    .find((r) => Math.abs(r.c.createdAt - l.at) < 2000);
  if (linked?.needsApproval && linked.c.status === "approved" && !ctx.canEdit) return fail("Die Aufgabe dazu ist schon freigegeben. Zum Ändern bitte entsperren.");
  db.transaction((tx) => {
    if (linked) reopenChore(tx, linked.c, linked.title);
    tx.delete(petLogs).where(eq(petLogs.id, logId)).run();
  });
  refresh();
  return ok;
});

// ============ Medikamente ============
export const saveMed = audited("saveMed", async (fd: FormData): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const pet = petOf(ctx, Number(fd.get("petId")));
  if (!pet) return fail("Tier nicht gefunden.");
  const name = str(fd, "name").slice(0, 60);
  if (!name) return fail("Bitte den Namen des Medikaments eingeben.");
  const times = parseTimes(str(fd, "times"));
  if (!times.length) return fail("Bitte mindestens eine Uhrzeit angeben, z. B. 08:00, 20:00.");
  const startsOn = optDate(fd, "startsOn") ?? nowIn(ctx.tz).date, endsOn = optDate(fd, "endsOn");
  if (endsOn && endsOn < startsOn) return fail("Das Ende liegt vor dem Beginn.");
  const stockN = str(fd, "stock") === "" ? null : Math.max(0, Math.min(100000, Math.round(Number(fd.get("stock")))));
  const values = { name, dose: opt(fd, "dose", 60), times: times.join(","), startsOn, endsOn, stock: Number.isFinite(stockN as number) ? stockN : null };
  const id = Number(fd.get("id")) || 0;
  if (id) getDb().update(petMeds).set(values).where(and(eq(petMeds.id, id), eq(petMeds.petId, pet.id))).run();
  else getDb().insert(petMeds).values({ ...values, petId: pet.id }).run();
  refresh();
  return ok;
});

export const deleteMed = audited("deleteMed", async (id: number): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const m = getDb().select().from(petMeds).where(eq(petMeds.id, id)).get();
  if (!m || !petOf(ctx, m.petId)) return fail("Medikament nicht gefunden.");
  getDb().transaction((tx) => { tx.delete(petLogs).where(and(eq(petLogs.medId, id))).run(); tx.delete(petMeds).where(eq(petMeds.id, id)).run(); });
  refresh();
  return ok;
});

/** Medikamentengabe abhaken oder zurücknehmen. Der Vorrat zählt mit. */
export const toggleDose = audited("toggleDose", async (medId: number, slot: string, asUserId?: number): Promise<Result> => {
  const ctx = await needLogin();
  const db = getDb();
  const m = db.select().from(petMeds).where(eq(petMeds.id, medId)).get();
  const pet = m && petOf(ctx, m.petId);
  if (!m || !pet) return fail("Medikament nicht gefunden.");
  if (!parseTimes(m.times).includes(slot)) return fail("Diese Uhrzeit gibt es nicht.");
  const today = nowIn(ctx.tz).date;
  const as = asUserId && ctx.people.some((p) => p.id === asUserId) ? asUserId : null;
  const ex = db.select().from(petLogs).where(and(eq(petLogs.petId, m.petId), eq(petLogs.medId, medId), eq(petLogs.day, today), eq(petLogs.slot, slot))).get();
  db.transaction((tx) => {
    if (ex) { tx.delete(petLogs).where(eq(petLogs.id, ex.id)).run(); if (m.stock !== null) tx.update(petMeds).set({ stock: m.stock + 1 }).where(eq(petMeds.id, medId)).run(); }
    else {
      tx.insert(petLogs).values({ petId: m.petId, kind: "med", medId, slot, userId: as ?? ctx.filterId ?? (ctx.isDisplay ? null : ctx.user.id), day: today, at: Date.now() }).run();
      if (m.stock !== null && m.stock > 0) tx.update(petMeds).set({ stock: m.stock - 1 }).where(eq(petMeds.id, medId)).run();
    }
  });
  refresh();
  return ok;
});

// ============ Gesundheit (nur Eltern) ============
export const saveHealth = audited("saveHealth", async (fd: FormData): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const pet = petOf(ctx, Number(fd.get("petId")));
  if (!pet) return fail("Tier nicht gefunden.");
  const title = str(fd, "title").slice(0, 60);
  if (!title) return fail("Bitte einen Titel eingeben.");
  const every = Number(fd.get("everyDays")) > 0 ? Math.min(3650, Math.round(Number(fd.get("everyDays")))) : null;
  const lastOn = optDate(fd, "lastOn");
  const dueExplicit = optDate(fd, "dueOn");
  const dueOn = dueExplicit ?? (lastOn ? nextDue(lastOn, every) : null);
  if (!dueOn && !lastOn) return fail("Bitte angeben, wann es zuletzt war oder wann es fällig ist.");
  const values = { title, everyDays: every, lastOn, dueOn };
  const id = Number(fd.get("id")) || 0;
  if (id) getDb().update(petHealth).set(values).where(and(eq(petHealth.id, id), eq(petHealth.petId, pet.id))).run();
  else getDb().insert(petHealth).values({ ...values, petId: pet.id }).run();
  refresh();
  return ok;
});

export const markHealthDone = audited("markHealthDone", async (id: number): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const h = getDb().select().from(petHealth).where(eq(petHealth.id, id)).get();
  if (!h || !petOf(ctx, h.petId)) return fail("Eintrag nicht gefunden.");
  const today = nowIn(ctx.tz).date;
  getDb().update(petHealth).set({ lastOn: today, dueOn: nextDue(today, h.everyDays) }).where(eq(petHealth.id, id)).run();
  refresh();
  return ok;
});

export const deleteHealth = audited("deleteHealth", async (id: number): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const h = getDb().select().from(petHealth).where(eq(petHealth.id, id)).get();
  if (!h || !petOf(ctx, h.petId)) return fail("Eintrag nicht gefunden.");
  getDb().delete(petHealth).where(eq(petHealth.id, id)).run();
  refresh();
  return ok;
});

export const addWeight = audited("addWeight", async (fd: FormData): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const pet = petOf(ctx, Number(fd.get("petId")));
  if (!pet) return fail("Tier nicht gefunden.");
  const grams = parseKg(str(fd, "kg"));
  if (!grams) return fail("Bitte das Gewicht in Kilogramm angeben, z. B. 4,35.");
  getDb().insert(petWeights).values({ petId: pet.id, date: optDate(fd, "date") ?? nowIn(ctx.tz).date, grams }).run();
  refresh();
  return ok;
});
export const deleteWeight = audited("deleteWeight", async (id: number): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const w = getDb().select().from(petWeights).where(eq(petWeights.id, id)).get();
  if (!w || !petOf(ctx, w.petId)) return fail("Eintrag nicht gefunden.");
  getDb().delete(petWeights).where(eq(petWeights.id, id)).run();
  refresh();
  return ok;
});

// ============ Kosten (nur Eltern) ============
export const addCost = audited("addCost", async (fd: FormData): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const pet = petOf(ctx, Number(fd.get("petId")));
  if (!pet) return fail("Tier nicht gefunden.");
  const cents = parseEuro(str(fd, "amount"));
  if (cents === null || cents <= 0) return fail("Bitte einen Betrag angeben, z. B. 45,90.");
  const cat = str(fd, "category");
  getDb().insert(petCosts).values({ petId: pet.id, date: optDate(fd, "date") ?? nowIn(ctx.tz).date, cents, category: COST_CATEGORIES.includes(cat) ? cat : "Sonstiges", note: opt(fd, "note", 120) }).run();
  refresh();
  return ok;
});
export const deleteCost = audited("deleteCost", async (id: number): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const c = getDb().select().from(petCosts).where(eq(petCosts.id, id)).get();
  if (!c || !petOf(ctx, c.petId)) return fail("Eintrag nicht gefunden.");
  getDb().delete(petCosts).where(eq(petCosts.id, id)).run();
  refresh();
  return ok;
});

// ============ Dokumente (nur Eltern) ============
const MAX_DOC = 7 * 1024 * 1024;
function docType(b: Buffer): { ext: string; mime: string } | null {
  if (b.length > 12 && b.subarray(0, 5).toString("latin1") === "%PDF-") return { ext: "pdf", mime: "application/pdf" };
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: "jpg", mime: "image/jpeg" };
  if (b.length > 8 && b.subarray(1, 4).toString("latin1") === "PNG") return { ext: "png", mime: "image/png" };
  if (b.length > 12 && b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP") return { ext: "webp", mime: "image/webp" };
  return null;
}
export const addPetDoc = audited("addPetDoc", async (fd: FormData): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const pet = petOf(ctx, Number(fd.get("petId")));
  if (!pet) return fail("Tier nicht gefunden.");
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return fail("Bitte eine Datei wählen.");
  if (file.size > MAX_DOC) return fail("Die Datei ist größer als 7 MB.");
  if (getDb().select().from(petDocs).where(eq(petDocs.petId, pet.id)).all().length >= 40) return fail("Es sind höchstens 40 Dokumente je Tier möglich.");
  const buf = Buffer.from(await file.arrayBuffer());
  const t = docType(buf);
  if (!t) return fail("Bitte ein PDF oder ein Foto (JPG, PNG, WebP) wählen.");
  const name = `${crypto.randomBytes(12).toString("hex")}.${t.ext}`;
  writePetDoc(name, buf);
  const title = (str(fd, "title") || file.name.replace(/\.[^.]+$/, "")).slice(0, 80) || "Dokument";
  getDb().insert(petDocs).values({ petId: pet.id, title, file: name, mime: t.mime }).run();
  refresh();
  return ok;
});
export const deletePetDoc = audited("deletePetDoc", async (id: number): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const d = getDb().select().from(petDocs).where(eq(petDocs.id, id)).get();
  if (!d || !petOf(ctx, d.petId)) return fail("Dokument nicht gefunden.");
  getDb().delete(petDocs).where(eq(petDocs.id, id)).run();
  removePetDoc(d.file);
  refresh();
  return ok;
});

// ============ Futter und Einkauf ============
/** Das Futter ist fast leer: kommt auf die Einkaufsliste (die mit Bring! verbundene, sonst "Einkauf"). */
export const foodLow = audited("foodLow", async (petId: number): Promise<Result> => {
  const ctx = await needLogin();
  const pet = petOf(ctx, petId);
  if (!pet) return fail("Tier nicht gefunden.");
  putOnShoppingList(ctx.family.id, pet.foodItem || `Futter für ${pet.name}`);
  refresh();
  return ok;
});

/** Neue Packung angebrochen: der Vorrat zählt ab heute. */
export const foodOpened = audited("foodOpened", async (petId: number): Promise<Result> => {
  const ctx = await needLogin();
  const pet = petOf(ctx, petId);
  if (!pet) return fail("Tier nicht gefunden.");
  getDb().update(pets).set({ foodStartedOn: nowIn(ctx.tz).date }).where(eq(pets.id, petId)).run();
  refresh();
  return ok;
});

// ============ Abwesenheit und Vertretung ============
export const saveAbsence = audited("saveAbsence", async (fd: FormData): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const userId = Number(fd.get("userId")), sub = Number(fd.get("substituteId")) || null;
  if (!ctx.people.some((p) => p.id === userId)) return fail("Bitte die Person wählen, die nicht da ist.");
  if (sub && (!ctx.people.some((p) => p.id === sub) || sub === userId)) return fail("Die Vertretung muss eine andere Person sein.");
  const from = str(fd, "fromDate"), to = str(fd, "toDate");
  if (!isDate(from) || !isDate(to) || to < from) return fail("Bitte einen gültigen Zeitraum wählen.");
  getDb().insert(absences).values({ familyId: ctx.family.id, userId, fromDate: from, toDate: to, substituteId: sub }).run();
  refresh();
  return ok;
});
export const deleteAbsence = audited("deleteAbsence", async (id: number): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  getDb().delete(absences).where(and(eq(absences.id, id), eq(absences.familyId, ctx.family.id))).run();
  refresh();
  return ok;
});
