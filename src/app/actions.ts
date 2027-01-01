"use server";

import { AUDIENCES, EFFECTS } from "@/lib/effects-core";
import { markNewsSeen } from "@/lib/news-state";

import { LOCKED } from "@/lib/locked";
import { freePoints } from "@/lib/queries";
import { dueOn, withCarry } from "@/lib/due";
import { parseRhythm } from "@/lib/rhythm";
import { audited } from "@/lib/audit";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, inArray, isNull, max, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  bringAccounts, bringLinks, calendarSources, choreCategories, choreSkips, chores, extEvents, choreCompletions, events, families, googleAccounts, listItems, lists, pointLedger, redemptions, rewards, sessions, timetable, users,
} from "@/db/schema";
import {
  allowAttempt, clearAttempts, cookieOpts, createSession, destroySession, failAttempt, getContext,
  hashSecret, setUnlock, verifySecret,
} from "@/lib/auth";
import { isColorKey } from "@/lib/colors";
import { newItem } from "@/lib/list-item";
import { categoryFor, rememberCategory } from "@/lib/category-db";
import { isCategory } from "@/lib/categories";
import { buildGoogleEvent, composeTitle } from "@/lib/gcal-write";
import { removeImage, storeAvatar, storeFramePhoto } from "@/lib/images";
import { immichConfig, syncImmich } from "@/lib/immich";
import { clampInt, safeSubfolder } from "@/lib/frame-core";
import { folderScan } from "@/lib/frame";
import { addDays, isDate, isTime, nowIn, toMin } from "@/lib/dates";
import { parseMinutes } from "@/lib/backlog";
import { notify, pushToUser, publicPushKey } from "@/lib/push";
import { framePhotos, notifications, packChecks, pushSubscriptions } from "@/db/schema";
import { parseBring } from "@/lib/morning";
import { searchPlaces, type Place } from "@/lib/weather";
import { loadCalItems, allHolidayItems } from "@/lib/calendar-items";
import { isState } from "@/lib/holidays";
import { ensureSchoolHolidays, schoolFetchedAt } from "@/lib/school-holidays";
import { clampBack, getViewSettings } from "@/lib/view-settings";
import { occursOn } from "@/lib/rules";
import { applyAssignees, isKind, resolveAssignee } from "@/lib/pet-core";
import { getExpedition } from "@/lib/expeditions";
import { getAbsences, getPet } from "@/lib/pets";
import { petLogs } from "@/db/schema";
import { createGoogleEvent, deleteGoogleEvent as removeGoogleEvent, disconnectAccount, getWriteTargets, refreshCalendarList, saveCredentials, syncAccount, syncSource, updateGoogleEvent } from "@/lib/google";
import { deleteSetting, setSetting } from "@/lib/settings";
import { bringLogin, loadBringLists } from "@/lib/bring";
import { syncLink, syncListSoon } from "@/lib/bring-sync";
import { encrypt } from "@/lib/secret";
import { explain } from "@/lib/errors";
import type { Ctx } from "@/lib/auth";
import { finishChore, reopenChore, tellParents, tellRejected } from "@/lib/chore-done";
import { settleCards } from "@/lib/cards";
import { dropTraveler } from "@/lib/trips";
import type { Result } from "@/lib/types";

const ok = { ok: true } as const;
const fail = (error: string) => ({ error });
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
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

// ============ Einrichtung und Anmeldung ============
export async function setup(fd: FormData): Promise<Result> {
  const db = getDb();
  if (db.select().from(families).get()) return fail("Die Einrichtung ist schon abgeschlossen.");
  const family = str(fd, "family"), name = str(fd, "name"), email = str(fd, "email").toLowerCase();
  const password = String(fd.get("password") ?? ""), pin = str(fd, "pin");
  if (!family || !name) return fail("Bitte Familienname und deinen Namen eingeben.");
  if (!/^\S+@\S+\.\S+$/.test(email)) return fail("Die E-Mail-Adresse sieht nicht richtig aus.");
  if (password.length < 8) return fail("Das Passwort braucht mindestens 8 Zeichen.");
  if (!/^\d{4,8}$/.test(pin)) return fail("Die PIN besteht aus 4 bis 8 Ziffern.");
  let tz = process.env.TZ || "Europe/Berlin";
  try { new Intl.DateTimeFormat("de", { timeZone: tz }); } catch { tz = "Europe/Berlin"; }
  const f = db.insert(families).values({ name: family, timezone: tz }).returning().get();
  const u = db.insert(users).values({
    familyId: f.id, name, role: "admin", colorKey: "teal", email,
    passwordHash: hashSecret(password), pinHash: hashSecret(pin),
  }).returning().get();
  db.insert(lists).values({ familyId: f.id, title: "Einkauf", emoji: "🛒" }).run();
  db.insert(choreCategories).values([["Haushalt", "🏠"], ["Schule", "🎒"], ["Tiere", "🐾"]].map(([name, emoji], i) => ({ familyId: f.id, name, emoji, sortOrder: i + 1 }))).run();
  markNewsSeen(u.id); // neu eingerichtet: nichts ist „neu“
  await createSession(u.id, false);
  redirect("/");
}

export async function login(fd: FormData): Promise<Result> {
  const email = str(fd, "email").toLowerCase();
  const password = String(fd.get("password") ?? "");
  const key = `login:${email}`;
  if (!allowAttempt(key)) return fail("Zu viele Versuche. Bitte in ein paar Minuten noch einmal probieren.");
  const user = getDb().select().from(users).where(and(eq(users.email, email), eq(users.active, true))).get();
  if (!user || !verifySecret(password, user.passwordHash)) {
    failAttempt(key);
    return fail("E-Mail oder Passwort stimmt nicht.");
  }
  clearAttempts(key);
  await createSession(user.id, fd.get("display") === "on");
  redirect("/");
}

export async function logout(): Promise<Result> {
  await destroySession();
  redirect("/login");
}

export async function setDisplayMode(on: boolean): Promise<Result> {
  const ctx = await needLogin();
  if (ctx.user.role === "child") return fail("Das darf nur ein Elternteil.");
  if (!on && !ctx.canEdit) return LOCKED;
  getDb().update(sessions).set({ isDisplay: on, expiresAt: Date.now() + (on ? 365 : 30) * 86_400_000 })
    .where(eq(sessions.id, ctx.sessionId)).run();
  refresh();
  return ok;
}

export async function unlock(fd: FormData): Promise<Result> {
  const ctx = await needLogin();
  const pin = str(fd, "pin");
  const key = `pin:${ctx.family.id}`;
  if (!allowAttempt(key)) return fail("Zu viele Versuche. Bitte in ein paar Minuten noch einmal probieren.");
  const match = ctx.people.some((p) => p.role !== "child" && verifySecret(pin, p.pinHash));
  if (!match) {
    failAttempt(key);
    return fail("Diese PIN stimmt nicht.");
  }
  clearAttempts(key);
  await setUnlock(ctx.sessionId);
  refresh();
  return ok;
}

export async function lock(): Promise<Result> {
  await needLogin();
  (await cookies()).delete("hh_unlock");
  refresh();
  return ok;
}

export async function setFilter(userId: number | null): Promise<Result> {
  const ctx = await needLogin();
  const jar = await cookies();
  if (userId && ctx.people.some((p) => p.id === userId)) jar.set("hh_filter", String(userId), cookieOpts(31_536_000));
  else jar.delete("hh_filter");
  refresh();
  return ok;
}

// ============ Profile ============
export const saveUser = audited("saveUser", async (fd: FormData): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const db = getDb();
  const id = Number(fd.get("id")) || 0;
  const name = str(fd, "name"), colorKey = str(fd, "colorKey");
  const emoji = str(fd, "emoji") || null;
  const email = str(fd, "email").toLowerCase() || null;
  const password = String(fd.get("password") ?? ""), pin = str(fd, "pin");
  const aliases = str(fd, "aliases").split(/[,;]/).map((a) => a.trim()).filter(Boolean).join(", ") || null;
  if (!name) return fail("Bitte einen Namen eingeben.");
  if (!isColorKey(colorKey)) return fail("Bitte eine Farbe wählen.");
  if (email && !/^\S+@\S+\.\S+$/.test(email)) return fail("Die E-Mail-Adresse sieht nicht richtig aus.");
  if (password && password.length < 8) return fail("Das Passwort braucht mindestens 8 Zeichen.");
  if (pin && !/^\d{4,8}$/.test(pin)) return fail("Die PIN besteht aus 4 bis 8 Ziffern.");
  if (email) {
    const clash = db.select().from(users).where(eq(users.email, email)).get();
    if (clash && clash.id !== id) return fail("Diese E-Mail-Adresse wird schon verwendet.");
  }
  const role = str(fd, "role") === "parent" ? "parent" : "child";
  const inSchool = role === "child" && fd.get("inSchool") === "on";
  const birthdayRaw = str(fd, "birthday");
  if (birthdayRaw && (!isDate(birthdayRaw) || addDays(birthdayRaw, 0) !== birthdayRaw || birthdayRaw < "1900-01-01" || birthdayRaw > nowIn(ctx.tz).date)) return fail("Das Geburtsdatum stimmt nicht.");
  const birthday = birthdayRaw || null;
  let photoName: string | null | undefined;
  const photo = fd.get("photo");
  if (photo instanceof File && photo.size > 0) {
    if (photo.size > 8_000_000) return fail("Das Foto ist größer als 8 MB.");
    try { photoName = await storeAvatar(Buffer.from(await photo.arrayBuffer())); } catch { return fail("Das Foto konnte nicht gelesen werden. Bitte JPG oder PNG nehmen."); }
  } else if (fd.get("removePhoto") === "on") photoName = null;
  if (id) {
    const u = db.select().from(users).where(and(eq(users.id, id), eq(users.familyId, ctx.family.id))).get();
    if (!u) return fail("Profil nicht gefunden.");
    if (email && !password && !u.passwordHash) return fail("Für die Anmeldung braucht das Profil ein Passwort.");
    db.update(users).set({
      name, colorKey, emoji, aliases, email, birthday, role: u.role === "admin" ? "admin" : role, inSchool: u.role === "admin" ? false : inSchool,
      ...(photoName !== undefined ? { photoName } : {}),
      ...(password ? { passwordHash: hashSecret(password) } : {}),
      ...(!email ? { passwordHash: null } : {}),
      ...(pin ? { pinHash: hashSecret(pin) } : {}),
    }).where(eq(users.id, id)).run();
  } else {
    if (email && !password) return fail("Für die Anmeldung braucht das Profil ein Passwort.");
    db.insert(users).values({
      familyId: ctx.family.id, name, role, inSchool, birthday, colorKey, emoji, aliases, email, photoName: photoName ?? null,
      passwordHash: password ? hashSecret(password) : null, pinHash: pin ? hashSecret(pin) : null,
    }).run();
  }
  refresh();
  return ok;
});

export const deleteUser = audited("deleteUser", async (id: number): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  if (id === ctx.user.id) return fail("Du kannst dein eigenes Profil nicht löschen.");
  const db = getDb();
  const u = db.select().from(users).where(and(eq(users.id, id), eq(users.familyId, ctx.family.id))).get();
  if (!u || u.role === "admin") return fail("Dieses Profil kann nicht gelöscht werden.");
  db.transaction((tx) => {
    tx.update(users).set({ active: false, email: null }).where(eq(users.id, id)).run();
    tx.delete(sessions).where(eq(sessions.userId, id)).run();
    tx.update(chores).set({ active: false }).where(eq(chores.assigneeId, id)).run();
    tx.delete(timetable).where(eq(timetable.personId, id)).run();
    dropTraveler(tx, ctx.family.id, { userId: id }, nowIn(ctx.tz).date);
  });
  refresh();
  return ok;
});

// ============ Termine ============
/** "" = Standard der Person (null), "none" = keine (-1), sonst Minuten vorher. */
function parseRemind(v: string): number | null {
  if (v === "none") return -1;
  if (v === "") return null;
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 0 && n <= 2880 ? n : null;
}

export const saveEvent = audited("saveEvent", async (fd: FormData): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const db = getDb();
  const id = Number(fd.get("id")) || 0;
  const title = str(fd, "title"), date = str(fd, "date");
  const allDay = fd.get("allDay") === "on";
  if (!title) return fail("Bitte einen Titel eingeben.");
  if (!isDate(date)) return fail("Bitte ein Datum wählen.");
  let endDate: string | null = null, startTime: string | null = null, endTime: string | null = null;
  if (allDay) {
    const e = str(fd, "endDate");
    if (e) {
      if (!isDate(e) || e < date) return fail("Das Enddatum liegt vor dem Start.");
      endDate = e > date ? e : null;
    }
  } else {
    startTime = str(fd, "startTime");
    endTime = str(fd, "endTime");
    if (!isTime(startTime) || !isTime(endTime)) return fail("Bitte Start- und Endzeit angeben.");
    if (toMin(endTime) === toMin(startTime)) return fail("Das Ende muss nach dem Start liegen.");
    if (toMin(endTime) < toMin(startTime)) endDate = addDays(date, 1); // über Nacht
  }
  const ids = [...new Set(fd.getAll("personId").map(Number).filter((id) => ctx.people.some((p) => p.id === id)))].sort((a, b) => a - b);
  const repeatRaw = str(fd, "repeat");
  const repeat: "none" | "daily" | "weekly" | "monthly" | "yearly" =
    (["daily", "weekly", "monthly", "yearly"] as const).find((r) => r === repeatRaw) ?? "none";
  if (!allDay && endDate && repeat !== "none") return fail("Termine über Nacht lassen sich nicht wiederholen. Lege sie einzeln an.");
  const target = str(fd, "target") || "local";
  if (target.startsWith("g:")) {
    const sourceId = Number(target.slice(2));
    const src = db.select({ s: calendarSources }).from(calendarSources).innerJoin(googleAccounts, eq(calendarSources.accountId, googleAccounts.id))
      .where(and(eq(calendarSources.id, sourceId), eq(googleAccounts.familyId, ctx.family.id))).get()?.s;
    if (!src) return fail("Der Google-Kalender wurde nicht gefunden.");
    const emoji = str(fd, "emoji");
    const names = ids.map((i) => ctx.people.find((p) => p.id === i)?.name).filter((n): n is string => !!n);
    const summary = composeTitle(emoji && emoji !== "📅" ? `${title} ${emoji}` : title, names, src.mode);
    const input = { title: summary, date, endDate, startTime, endTime, allDay, repeat, location: str(fd, "location") || null };
    try {
      const extId = Number(fd.get("extId")) || 0;
      if (extId) {
        const ext = db.select().from(extEvents).where(and(eq(extEvents.id, extId), eq(extEvents.sourceId, sourceId))).get();
        if (!ext) return fail("Der Termin wurde nicht gefunden. Bitte abgleichen.");
        // Termine über mehrere Tage liegen tageweise vor: ein Teilstück zu speichern, würde den Rest abschneiden
        if (!ext.allDay && db.select().from(extEvents).where(and(eq(extEvents.sourceId, sourceId), eq(extEvents.googleId, ext.googleId))).all().length > 1)
          return fail("Dieser Termin geht über mehrere Tage. Bitte im Google-Kalender ändern.");
        await updateGoogleEvent(sourceId, ext.googleId, buildGoogleEvent(input, ctx.tz, { patch: true }));
      } else await createGoogleEvent(sourceId, buildGoogleEvent(input, ctx.tz));
    } catch (e) {
      // Nach einer Zeitüberschreitung ist offen, ob Google den Termin schon hat
      if (e instanceof Error && e.name === "TimeoutError") return fail("Google hat nicht rechtzeitig geantwortet. Bitte erst im Google-Kalender nachsehen, ob der Termin angekommen ist, bevor du noch einmal speicherst.");
      return fail(explain(e, "Google"));
    }
    refresh();
    return ok;
  }
  const values = {
    title, emoji: str(fd, "emoji") || null, personId: ids[0] ?? null, personIds: ids.join(","), date, endDate, startTime, endTime, allDay, repeat,
    location: str(fd, "location") || null,
    remindMin: parseRemind(str(fd, "remindMin")),
    noSchool: allDay && fd.get("noSchool") === "on",
    petId: (Number(fd.get("petId")) || 0) && getPet(ctx.family.id, Number(fd.get("petId"))) ? Number(fd.get("petId")) : null,
  };
  const day = str(fd, "onlyDay"); // nur ein Termin einer Serie: Serie lässt den Tag aus, dafür entsteht ein einzelner Termin
  if (id && day) {
    const done = db.transaction((tx) => {
      if (!skipDay(tx, ctx.family.id, id, day)) return false;
      tx.insert(events).values({ ...values, repeat: "none", familyId: ctx.family.id, createdBy: ctx.user.id }).run();
      return true;
    });
    if (!done) return fail("Diesen Termin der Serie gibt es nicht mehr.");
  } else if (id) db.update(events).set(values).where(and(eq(events.id, id), eq(events.familyId, ctx.family.id))).run();
  else db.insert(events).values({ ...values, familyId: ctx.family.id, createdBy: ctx.user.id }).run();
  refresh();
  return ok;
});

export const deleteGoogleEvent = audited("deleteGoogleEvent", async (extId: number): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const db = getDb();
  const row = db.select({ e: extEvents }).from(extEvents).innerJoin(calendarSources, eq(extEvents.sourceId, calendarSources.id))
    .innerJoin(googleAccounts, eq(calendarSources.accountId, googleAccounts.id))
    .where(and(eq(extEvents.id, extId), eq(googleAccounts.familyId, ctx.family.id))).get()?.e;
  if (!row) return fail("Der Termin wurde nicht gefunden.");
  try {
    await removeGoogleEvent(row.sourceId, row.googleId);
  } catch (e) {
    return fail(explain(e, "Google"));
  }
  refresh();
  return ok;
});

export const setWriteTarget = audited("setWriteTarget", async (fd: FormData): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const value = str(fd, "target");
  if (!getWriteTargets(ctx.family.id).targets.some((t) => t.value === value)) return fail("Bitte ein Ziel wählen.");
  setSetting("calendar_write_target", value);
  refresh();
  return ok;
});

/** Eine Serie lässt diesen einen Tag aus. false, wenn dort (nicht mehr) nichts stattfindet. */
function skipDay(tx: Pick<ReturnType<typeof getDb>, "select" | "update">, familyId: number, id: number, day: string): boolean {
  const ev = tx.select().from(events).where(and(eq(events.id, id), eq(events.familyId, familyId))).get();
  if (!ev || ev.repeat === "none" || !isDate(day) || !occursOn(ev, day)) return false;
  tx.update(events).set({ skipDates: [...ev.skipDates.split(",").filter(Boolean), day].sort().join(",") }).where(eq(events.id, id)).run();
  return true;
}

/** Mit `day` fällt nur dieser Termin der Serie aus, sonst wird der Termin (bei Serien: alle) gelöscht. */
export const deleteEvent = audited("deleteEvent", async (id: number, day?: string): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  if (day) {
    if (!skipDay(getDb(), ctx.family.id, id, day)) return fail("Diesen Termin der Serie gibt es nicht mehr.");
  } else getDb().delete(events).where(and(eq(events.id, id), eq(events.familyId, ctx.family.id))).run();
  refresh();
  return ok;
});

// ============ Aufgaben und Punkte ============
export const saveChore = audited("saveChore", async (fd: FormData): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const db = getDb();
  const id = Number(fd.get("id")) || 0;
  const title = str(fd, "title");
  if (!title) return fail("Bitte einen Titel eingeben.");
  const assignee = Number(fd.get("assigneeId")) || null;
  const assigneeId = assignee && ctx.people.some((p) => p.id === assignee) ? assignee : null;
  const once = str(fd, "recurrence") === "once";
  const onceDate = once ? str(fd, "onceDate") : "";
  if (once && !isDate(onceDate)) return fail("Bitte ein Datum für die einmalige Aufgabe wählen.");
  const rhythm = once ? null : parseRhythm(fd, nowIn(ctx.tz).date);
  if (typeof rhythm === "string") return fail(rhythm);
  const days = once || (rhythm && rhythm.repeatUnit !== "week") ? "" : [...new Set(fd.getAll("day").map(Number).filter((d) => d >= 1 && d <= 7))].sort().join(",");
  const tod = str(fd, "timeOfDay");
  const timeOfDay: "morning" | "day" | "evening" = tod === "morning" || tod === "evening" ? tod : "day";
  const points = Math.max(0, Math.min(100, Math.round(Number(fd.get("points")) || 0)));
  const petIdRaw = Number(fd.get("petId")) || null;
  const petId = petIdRaw && getPet(ctx.family.id, petIdRaw) ? petIdRaw : null;
  const kindRaw = str(fd, "petKind");
  const petKind = petId && isKind(kindRaw) ? kindRaw : null;
  // Abwechseln: die gewählten Personen in der Reihenfolge des Antippens
  const turns = once ? [] : [...new Set(fd.getAll("rotate").map(Number).filter((n) => ctx.people.some((p) => p.id === n)))];
  if (turns.length === 1) return fail("Zum Abwechseln bitte mindestens zwei Personen wählen.");
  const rotateIds = turns.join(",");
  const categoryId = newCategoryId(ctx.family.id, str(fd, "newCategory")) ?? categoryOf(ctx.family.id, fd.get("categoryId"));
  const values = {
    petId, petKind, rotateIds, categoryId,
    ...(once && fd.has("expeditionId") ? { expeditionId: expeditionOf(ctx.family.id, fd.get("expeditionId")) } : {}),
    ...(!once ? { expeditionId: null } : {}),
    title, emoji: str(fd, "emoji") || null, assigneeId: rotateIds ? null : assigneeId, days, timeOfDay, points, onceDate: once ? onceDate : null,
    estimateMinutes: parseMinutes(fd.get("estimateMinutes")),
    remindTime: (assigneeId || rotateIds) && isTime(str(fd, "remindTime")) ? str(fd, "remindTime") : null,
    needsApproval: fd.get("needsApproval") === "on",
    repeatUnit: rhythm?.repeatUnit ?? ("week" as const), repeatEvery: rhythm?.repeatEvery ?? 1, monthRule: rhythm?.monthRule ?? "",
  };
  if (id) {
    const cur = db.select().from(chores).where(and(eq(chores.id, id), eq(chores.familyId, ctx.family.id))).get();
    if (cur?.backlog) return fail("Diese Aufgabe liegt im Backlog und wird dort bearbeitet.");
    const moved = cur && cur.onceDate !== values.onceDate;
    const changed = !cur || cur.onceDate !== null || (["repeatUnit", "repeatEvery", "monthRule", "days"] as const).some((k) => cur[k] !== values[k]) || (rhythm !== null && cur.startsOn !== rhythm.from);
    db.update(chores).set({ ...values, ...(moved ? { overdueSince: null } : {}), ...(rhythm ? { startsOn: rhythm.from, repeatSince: changed ? nowIn(ctx.tz).date : cur?.repeatSince ?? null } : { repeatSince: changed && !once ? nowIn(ctx.tz).date : cur?.repeatSince ?? null }) }).where(and(eq(chores.id, id), eq(chores.familyId, ctx.family.id))).run();
  } else {
    // Neu: je gewählter Person und Tageszeit eine eigene Aufgabe. Beim Abwechseln entscheidet die Rotation.
    const who = rotateIds ? [null] : [...new Set(fd.getAll("assigneeId").map((v) => (ctx.people.some((p) => p.id === Number(v)) ? Number(v) : null)))];
    const chosen = new Set(fd.getAll("timeOfDay").map(String));
    const picked = (["morning", "day", "evening"] as const).filter((t) => chosen.has(t));
    const times = picked.length ? picked : [timeOfDay];
    const persons = who.some((p) => p !== null) ? who.filter((p) => p !== null) : [null]; // „Allgemein“ nie zusätzlich zu Personen
    const startsOn = once ? onceDate : rhythm?.from ?? nowIn(ctx.tz).date;
    db.transaction((tx) => {
      for (const person of persons) for (const time of times) {
        const at = times.length > 1 ? str(fd, `remindTime_${time}`) : str(fd, "remindTime");
        tx.insert(chores).values({
          ...values, familyId: ctx.family.id, startsOn, repeatSince: rhythm ? nowIn(ctx.tz).date : null, timeOfDay: time,
          assigneeId: rotateIds ? null : person, remindTime: (person || rotateIds) && isTime(at) ? at : null,
        }).run();
      }
    });
  }
  refresh();
  return ok;
});

// ============ Backlog (nur Eltern) ============
/** Backlog-Aufgabe anlegen oder ändern. Mehrere mögliche Personen, entschieden wird erst beim Zuweisen. */
export const saveBacklogItem = audited("saveBacklogItem", async (fd: FormData): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const db = getDb();
  const id = Number(fd.get("id")) || 0;
  const title = str(fd, "title");
  if (!title) return fail("Bitte einen Titel eingeben.");
  const candidateIds = [...new Set(fd.getAll("personId").map(Number))].filter((n) => ctx.people.some((p) => p.id === n)).join(",");
  const tod = str(fd, "timeOfDay");
  const values = {
    title, emoji: str(fd, "emoji") || null, candidateIds, assigneeId: null as number | null, days: "", onceDate: null as string | null,
    timeOfDay: (tod === "morning" || tod === "evening" ? tod : "day") as "morning" | "day" | "evening",
    points: Math.max(0, Math.min(100, Math.round(Number(fd.get("points")) || 0))),
    estimateMinutes: parseMinutes(fd.get("estimateMinutes")),
    needsApproval: fd.get("needsApproval") === "on", backlog: true,
    ...(fd.has("expeditionId") ? { expeditionId: expeditionOf(ctx.family.id, fd.get("expeditionId")) } : {}), // ohne Feld bleibt die Zuordnung unverändert
  };
  if (id) {
    const own = db.select().from(chores).where(and(eq(chores.id, id), eq(chores.familyId, ctx.family.id), eq(chores.backlog, true))).get();
    if (!own) return fail("Aufgabe nicht im Backlog gefunden.");
    db.update(chores).set(values).where(eq(chores.id, id)).run();
  } else db.insert(chores).values({ ...values, familyId: ctx.family.id, startsOn: nowIn(ctx.tz).date, sortOrder: nextBacklogOrder(ctx.family.id) }).run();
  refresh();
  return ok;
});

// ============ Kategorien für Aufgaben ============
/** Nur eine Kategorie der eigenen Familie, sonst keine. */
function categoryOf(familyId: number, raw: FormDataEntryValue | null): number | null {
  const id = Number(raw) || 0;
  return id && getDb().select().from(choreCategories).where(and(eq(choreCategories.id, id), eq(choreCategories.familyId, familyId))).get() ? id : null;
}

/** Im Aufgabendialog neu eingetippte Kategorie: vorhandene mit dem Namen nehmen, sonst anlegen. */
function newCategoryId(familyId: number, raw: string): number | null {
  const name = raw.slice(0, 30);
  if (!name) return null;
  const db = getDb();
  const own = db.select().from(choreCategories).where(eq(choreCategories.familyId, familyId)).all();
  return own.find((c) => c.name.toLocaleLowerCase("de-DE") === name.toLocaleLowerCase("de-DE"))?.id
    ?? db.insert(choreCategories).values({ familyId, name, sortOrder: Math.max(0, ...own.map((c) => c.sortOrder)) + 1 }).returning().get().id;
}

export const saveChoreCategory = audited("saveChoreCategory", async (fd: FormData): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const id = Number(fd.get("id")) || 0;
  const name = str(fd, "name").slice(0, 30);
  if (!name) return fail("Bitte einen Namen eingeben.");
  const db = getDb();
  const own = db.select().from(choreCategories).where(eq(choreCategories.familyId, ctx.family.id)).all();
  if (own.some((c) => c.id !== id && c.name.toLocaleLowerCase("de-DE") === name.toLocaleLowerCase("de-DE"))) return fail("Diese Kategorie gibt es schon.");
  const values = { name, emoji: str(fd, "emoji") || null };
  if (id) db.update(choreCategories).set(values).where(and(eq(choreCategories.id, id), eq(choreCategories.familyId, ctx.family.id))).run();
  else db.insert(choreCategories).values({ ...values, familyId: ctx.family.id, sortOrder: Math.max(0, ...own.map((c) => c.sortOrder)) + 1 }).run();
  refresh();
  return ok;
});

/** Die Aufgaben bleiben, sie stehen danach ohne Kategorie da. */
export const deleteChoreCategory = audited("deleteChoreCategory", async (id: number): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  getDb().transaction((tx) => {
    tx.update(chores).set({ categoryId: null }).where(and(eq(chores.categoryId, id), eq(chores.familyId, ctx.family.id))).run();
    tx.delete(choreCategories).where(and(eq(choreCategories.id, id), eq(choreCategories.familyId, ctx.family.id))).run();
  });
  refresh();
  return ok;
});

/** Nur eine Expedition der eigenen Familie, sonst keine. */
function expeditionOf(familyId: number, raw: FormDataEntryValue | null): number | null {
  const id = Number(raw) || 0;
  return id && getExpedition(familyId, id) ? id : null;
}

function nextBacklogOrder(familyId: number): number {
  const m = getDb().select({ m: max(chores.sortOrder) }).from(chores).where(and(eq(chores.familyId, familyId), eq(chores.backlog, true))).get();
  return (m?.m ?? 0) + 1;
}

/** Neue Reihenfolge im Backlog (per Ziehen). Die Liste enthält alle Backlog-Aufgaben in der gewünschten Reihenfolge. */
export const reorderBacklog = audited("reorderBacklog", async (ids: number[]): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const wanted = [...new Set(ids)].filter((n) => Number.isInteger(n));
  const db = getDb();
  const rows = db.select({ id: chores.id }).from(chores)
    .where(and(inArray(chores.id, wanted), eq(chores.familyId, ctx.family.id), eq(chores.backlog, true), eq(chores.active, true))).all();
  if (rows.length !== wanted.length) return fail("Eine Aufgabe ist nicht mehr im Backlog.");
  db.transaction((tx) => {
    wanted.forEach((id, i) => tx.update(chores).set({ sortOrder: i + 1 }).where(eq(chores.id, id)).run());
  });
  refresh();
  return ok;
});

/** Backlog-Aufgaben auf einen Tag legen. Es muss genau eine Person gewählt werden. */
export const assignBacklog = audited("assignBacklog", async (ids: number[], date: string, personId: number, timeOfDay?: string): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  if (!isDate(date)) return fail("Bitte einen Tag wählen.");
  if (!ctx.people.some((p) => p.id === personId)) return fail("Bitte eine Person wählen.");
  const wanted = [...new Set(ids)].filter((n) => Number.isInteger(n));
  if (!wanted.length) return fail("Bitte Aufgaben wählen.");
  const db = getDb();
  const rows = db.select().from(chores)
    .where(and(inArray(chores.id, wanted), eq(chores.familyId, ctx.family.id), eq(chores.backlog, true), eq(chores.active, true))).all();
  if (rows.length !== wanted.length) return fail("Eine Aufgabe ist nicht mehr im Backlog.");
  const tod = timeOfDay === "morning" || timeOfDay === "day" || timeOfDay === "evening" ? timeOfDay : undefined;
  db.transaction((tx) => {
    for (const c of rows)
      tx.update(chores).set({ backlog: false, onceDate: date, overdueSince: null, startsOn: date, assigneeId: personId, candidateIds: "", ...(tod ? { timeOfDay: tod } : {}) })
        .where(eq(chores.id, c.id)).run();
  });
  refresh();
  return ok;
});

/** Zurück ins Backlog (Rückgängig oder später). Nur solange noch nichts erledigt wurde. */
export const returnToBacklog = audited("returnToBacklog", async (id: number): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const db = getDb();
  const c = db.select().from(chores).where(and(eq(chores.id, id), eq(chores.familyId, ctx.family.id), eq(chores.active, true))).get();
  if (!c || !c.onceDate || c.backlog) return fail("Nur einmalige Aufgaben mit Tag können zurück ins Backlog.");
  if (db.select().from(choreCompletions).where(eq(choreCompletions.choreId, id)).get()) return fail("Die Aufgabe wurde schon erledigt.");
  db.update(chores).set({ backlog: true, onceDate: null, overdueSince: null, assigneeId: null, candidateIds: c.assigneeId ? String(c.assigneeId) : "", sortOrder: nextBacklogOrder(ctx.family.id) }).where(eq(chores.id, id)).run();
  refresh();
  return ok;
});

export const deleteChore = audited("deleteChore", async (id: number): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  getDb().update(chores).set({ active: false }).where(and(eq(chores.id, id), eq(chores.familyId, ctx.family.id))).run();
  refresh();
  return ok;
});

/** Aufgabe abhaken oder wieder öffnen. Kinder dürfen nur heute und nur Offenes ändern. */
export const toggleChore = audited("toggleChore", async (choreId: number, date: string, asUserId?: number): Promise<Result> => {
  const ctx = await needLogin();
  const as = asUserId && ctx.people.some((p) => p.id === asUserId) ? asUserId : null;
  if (!isDate(date)) return fail("Ungültiges Datum.");
  if (date !== nowIn(ctx.tz).date && !ctx.canEdit) return fail("Andere Tage kann nur ein Elternteil ändern.");
  const db = getDb();
  const chore = db.select().from(chores)
    .where(and(eq(chores.id, choreId), eq(chores.familyId, ctx.family.id), eq(chores.active, true))).get();
  if (!chore || chore.backlog) return fail("Aufgabe nicht gefunden.");
  const existing = db.select().from(choreCompletions)
    .where(and(eq(choreCompletions.choreId, choreId), eq(choreCompletions.date, date))).get();

  if (existing) {
    // Ohne Freigabe verbucht: ein Fehltipp lässt sich ein paar Minuten lang selbst zurücknehmen
    const slip = !chore.needsApproval && Date.now() - existing.createdAt < 10 * 60_000;
    if (existing.status === "approved" && !ctx.canEdit && !slip)
      return fail(!chore.needsApproval ? "Schon verbucht. Zurücknehmen können es jetzt nur die Eltern." : "Schon freigegeben. Zurücknehmen können es nur die Eltern.");
    db.transaction((tx) => {
      reopenChore(tx, existing, chore.title);
      if (chore.petId && chore.petKind) { // das Protokoll-Eintrag zur Aufgabe wieder entfernen (der neueste dieses Tages)
        const l = tx.select().from(petLogs).where(and(eq(petLogs.petId, chore.petId), eq(petLogs.kind, chore.petKind), eq(petLogs.day, date))).orderBy(sql`${petLogs.at} desc`).get();
        if (l) tx.delete(petLogs).where(eq(petLogs.id, l.id)).run();
      }
    });
  } else {
    if (chore.tripId) return fail("Diese Aufgabe erledigt sich über die Packliste.");
    const eff = resolveAssignee(withCarry(chore, date), date, getAbsences(ctx.family.id)); // Wechsel und Vertretung bei Tieraufgaben
    const extra = await finishChore(ctx, chore, date, { doneBy: as ?? ctx.filterId ?? eff ?? null, pointsUserId: eff ?? as ?? ctx.filterId ?? null });
    refresh();
    // Konfetti; der große Regen, wenn für diese Person (ohne Zuordnung: für alle) heute nichts mehr offen ist
    const cheer: "small" | "big" = date === nowIn(ctx.tz).date && nothingLeft(ctx.family.id, date, eff ?? null) ? "big" : "small";
    return { ...ok, ...extra, cheer };
  }
  refresh();
  return ok;
});

/**
 * Für heute auslassen (nur Eltern): keine Punkte, morgen geht es normal weiter, auch Überfälliges ist damit weg.
 * `all` nimmt alle offenen Aufgaben derselben Person mit, etwa wenn ein Kind krank ist. Beim Abwechseln bleibt dieselbe Person dran.
 */
export const skipChore = audited("skipChore", async (choreId: number, all = false): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const db = getDb(), today = nowIn(ctx.tz).date;
  const due = applyAssignees(dueOn(db.select().from(chores).where(and(eq(chores.familyId, ctx.family.id), eq(chores.active, true))).all(), today, today), today, getAbsences(ctx.family.id));
  const one = due.find((c) => c.id === choreId);
  if (!one) return fail("Die Aufgabe steht heute nicht an.");
  if (one.tripId) return fail("Diese Aufgabe erledigt sich über die Packliste.");
  const done = new Set(db.select({ id: choreCompletions.choreId }).from(choreCompletions).where(and(eq(choreCompletions.date, today), inArray(choreCompletions.choreId, due.map((c) => c.id)))).all().map((c) => c.id));
  if (done.has(one.id)) return fail("Die Aufgabe ist schon erledigt.");
  const list = all && one.assigneeId !== null ? due.filter((c) => c.assigneeId === one.assigneeId && !c.tripId && !done.has(c.id)) : [one];
  db.insert(choreSkips).values(list.map((c) => ({ choreId: c.id, date: today, skippedBy: ctx.user.id }))).onConflictDoNothing().run();
  await settleCards(ctx.family.id); // war es das Letzte, was für heute fehlte?
  refresh();
  return ok;
});

/** Ausgelassenes doch wieder auf die heutige Liste setzen. */
export const unskipChore = audited("unskipChore", async (choreId: number): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const db = getDb();
  if (!db.select().from(chores).where(and(eq(chores.id, choreId), eq(chores.familyId, ctx.family.id))).get()) return fail("Aufgabe nicht gefunden.");
  db.delete(choreSkips).where(and(eq(choreSkips.choreId, choreId), eq(choreSkips.date, nowIn(ctx.tz).date))).run();
  refresh();
  return ok;
});

function nothingLeft(familyId: number, date: string, person: number | null) {
  const db = getDb();
  const rows = db.select().from(chores).where(and(eq(chores.familyId, familyId), eq(chores.active, true))).all().filter((c) => !c.backlog);
  const mine = applyAssignees(dueOn(rows, date, date), date, getAbsences(familyId)).filter((c) => person === null || c.assigneeId === person);
  const done = new Set(db.select({ id: choreCompletions.choreId }).from(choreCompletions).where(eq(choreCompletions.date, date)).all().map((d) => d.id));
  return mine.every((c) => done.has(c.id));
}

async function approveOne(ctx: Ctx, id: number): Promise<Result> {
  const db = getDb();
  const c = db.select().from(choreCompletions).where(eq(choreCompletions.id, id)).get();
  if (!c || c.status !== "pending") return fail("Diese Freigabe gibt es nicht mehr.");
  const chore = db.select().from(chores).where(eq(chores.id, c.choreId)).get();
  if (!chore || chore.familyId !== ctx.family.id) return fail("Aufgabe nicht gefunden.");
  db.transaction((tx) => {
    tx.update(choreCompletions).set({ status: "approved", approvedBy: ctx.user.id }).where(eq(choreCompletions.id, id)).run();
    if (c.pointsUserId && c.points > 0)
      tx.insert(pointLedger).values({
        userId: c.pointsUserId, delta: c.points, reason: `${chore.emoji ?? ""} ${chore.title}`.trim(),
        refType: "completion", refId: id,
      }).run();
  });
  const kid = c.pointsUserId ? ctx.people.find((p) => p.id === c.pointsUserId) : undefined;
  if (kid?.email)
    await notify([{ familyId: ctx.family.id, userId: kid.id, kind: "approved", title: "Freigegeben 🎉", body: `${`${chore.emoji ?? ""} ${chore.title}`.trim()}${c.points ? ` · +${c.points} Punkte` : ""}`, url: "/schaetze", dedupeKey: `approved:${id}` }]);
  await settleCards(ctx.family.id);
  refresh();
  return ok;
}

export const approveCompletion = audited("approveCompletion", async (id: number): Promise<Result> => {
  const ctx = await needEdit();
  return ctx ? approveOne(ctx, id) : LOCKED;
});

export const approveAll = audited("approveAll", async (): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const pending = getDb().select({ id: choreCompletions.id }).from(choreCompletions).innerJoin(chores, eq(chores.id, choreCompletions.choreId))
    .where(and(eq(chores.familyId, ctx.family.id), eq(choreCompletions.status, "pending"))).all();
  for (const p of pending) await approveOne(ctx, p.id);
  return ok;
});

export const rejectCompletion = audited("rejectCompletion", async (id: number): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const db = getDb();
  const c = db.select().from(choreCompletions).where(and(eq(choreCompletions.id, id), eq(choreCompletions.status, "pending"))).get();
  const chore = c && db.select().from(chores).where(and(eq(chores.id, c.choreId), eq(chores.familyId, ctx.family.id))).get();
  if (c && chore) {
    db.delete(choreCompletions).where(eq(choreCompletions.id, id)).run();
    await tellRejected(ctx, chore, c);
  }
  refresh();
  return ok;
});

// ============ Schätze (Belohnungen) ============
export const saveReward = audited("saveReward", async (fd: FormData): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const id = Number(fd.get("id")) || 0;
  const title = str(fd, "title");
  const cost = Math.round(Number(fd.get("cost")));
  if (!title) return fail("Bitte einen Titel eingeben.");
  if (!(cost >= 1 && cost <= 100000)) return fail("Bitte einen Preis in Punkten angeben.");
  const values = { title, emoji: str(fd, "emoji") || null, cost };
  const db = getDb();
  if (id) db.update(rewards).set(values).where(and(eq(rewards.id, id), eq(rewards.familyId, ctx.family.id))).run();
  else db.insert(rewards).values({ ...values, familyId: ctx.family.id }).run();
  refresh();
  return ok;
});

export const deleteReward = audited("deleteReward", async (id: number): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  getDb().update(rewards).set({ active: false }).where(and(eq(rewards.id, id), eq(rewards.familyId, ctx.family.id))).run();
  refresh();
  return ok;
});

export const requestRedemption = audited("requestRedemption", async (rewardId: number, fd: FormData): Promise<Result> => {
  const ctx = await needLogin();
  const userId = Number(fd.get("personId"));
  if (!ctx.people.some((p) => p.id === userId)) return fail("Bitte wählen, wer einlöst.");
  const db = getDb();
  const reward = db.select().from(rewards)
    .where(and(eq(rewards.id, rewardId), eq(rewards.familyId, ctx.family.id), eq(rewards.active, true))).get();
  if (!reward) return fail("Diesen Schatz gibt es nicht mehr.");
  const missing = reward.cost - (freePoints()[userId] ?? 0);
  if (missing > 0) return fail(`Dafür fehlen noch ${missing} ${missing === 1 ? "Punkt" : "Punkte"}. Offene Anfragen sind schon abgezogen.`);
  const red = db.insert(redemptions).values({ rewardId, userId, cost: reward.cost }).returning().get();
  const kid = ctx.people.find((p) => p.id === userId)?.name ?? "Jemand";
  await tellParents(ctx, `redemption:${red.id}`, "Schatz-Anfrage", `${kid} möchte ${`${reward.emoji ?? ""} ${reward.title}`.trim()} einlösen (${reward.cost} ${reward.cost === 1 ? "Punkt" : "Punkte"})`, "/schaetze");
  refresh();
  return ok;
});

export const resolveRedemption = audited("resolveRedemption", async (id: number, approve: boolean): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const db = getDb();
  const r = db.select().from(redemptions).where(and(eq(redemptions.id, id), eq(redemptions.status, "requested"))).get();
  if (!r) return fail("Diese Anfrage gibt es nicht mehr.");
  if (!approve) {
    db.update(redemptions).set({ status: r.cost === 0 ? "voucher" : "rejected" }).where(eq(redemptions.id, id)).run();
  } else {
    const reward = db.select().from(rewards).where(eq(rewards.id, r.rewardId)).get();
    const balance = Number(
      db.select({ t: sql<number>`coalesce(sum(${pointLedger.delta}), 0)` }).from(pointLedger)
        .where(eq(pointLedger.userId, r.userId)).get()?.t ?? 0,
    );
    if (r.cost > 0 && balance < r.cost) return fail(`Dafür fehlen Punkte: ${balance} von ${r.cost} vorhanden.`);
    db.transaction((tx) => {
      tx.update(redemptions).set({ status: "approved", decidedAt: Date.now() }).where(eq(redemptions.id, id)).run();
      if (r.cost > 0) tx.insert(pointLedger).values({
        userId: r.userId, delta: -r.cost, reason: `Eingelöst: ${reward?.emoji ?? ""} ${reward?.title ?? "Schatz"}`.trim(),
        refType: "redemption", refId: id,
      }).run();
    });
  }
  refresh();
  return ok;
});

// ============ Google-Kalender ============
export const saveGoogleCredentials = audited("saveGoogleCredentials", async (fd: FormData): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  if (ctx.user.role !== "admin") return fail("Das darf nur der Admin.");
  const id = str(fd, "clientId"), secret = str(fd, "clientSecret");
  if (!id.endsWith(".apps.googleusercontent.com")) return fail("Die Client-ID endet normalerweise auf .apps.googleusercontent.com.");
  if (secret.length < 8) return fail("Bitte das Client-Secret eintragen.");
  saveCredentials(id, secret);
  refresh();
  return ok;
});

export const saveGoogleSources = audited("saveGoogleSources", async (accountId: number, fd: FormData): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const db = getDb();
  const acc = db.select().from(googleAccounts).where(and(eq(googleAccounts.id, accountId), eq(googleAccounts.familyId, ctx.family.id))).get();
  if (!acc) return fail("Konto nicht gefunden.");
  const enabledIds = new Set(fd.getAll("enabled").map(Number));
  const fresh: number[] = [];
  for (const s of db.select().from(calendarSources).where(eq(calendarSources.accountId, accountId)).all()) {
    const mode = str(fd, `mode_${s.id}`) === "person" ? "person" : "family";
    const kind = str(fd, `kind_${s.id}`) === "birthday" ? "birthday" : "regular";
    const owner = Number(fd.get(`owner_${s.id}`)) || null;
    const ownerUserId = owner && ctx.people.some((p) => p.id === owner) ? owner : acc.ownerUserId;
    const enabled = enabledIds.has(s.id);
    db.update(calendarSources).set({ enabled, mode, kind, ownerUserId }).where(eq(calendarSources.id, s.id)).run();
    if (enabled && !s.enabled) fresh.push(s.id);
  }
  for (const id of fresh) await syncSource(id); // Fehler landen am Kalender, nicht hier
  refresh();
  return ok;
});

export async function syncGoogleNow(accountId: number): Promise<Result> {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const acc = getDb().select().from(googleAccounts).where(and(eq(googleAccounts.id, accountId), eq(googleAccounts.familyId, ctx.family.id))).get();
  if (!acc) return fail("Konto nicht gefunden.");
  const err = await syncAccount(accountId);
  refresh();
  return err ? fail(err) : ok;
}

export async function refreshGoogleCalendars(accountId: number): Promise<Result> {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  try {
    await refreshCalendarList(accountId);
  } catch (e) {
    return fail(explain(e, "Google"));
  }
  refresh();
  return ok;
}

export const disconnectGoogle = audited("disconnectGoogle", async (accountId: number): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const acc = getDb().select().from(googleAccounts).where(and(eq(googleAccounts.id, accountId), eq(googleAccounts.familyId, ctx.family.id))).get();
  if (!acc) return fail("Konto nicht gefunden.");
  await disconnectAccount(accountId);
  refresh();
  return ok;
});

// ============ Listen und Einkauf ============
const ITEM_MAX = 80;

/** Liste der Familie. Versteckte Listen (Geschenke) gibt es nur für Eltern, Kinder bekommen sie nie. */
async function listOf(ctx: Awaited<ReturnType<typeof needLogin>>, listId: number) {
  const l = getDb().select().from(lists).where(and(eq(lists.id, listId), eq(lists.familyId, ctx.family.id), eq(lists.active, true))).get();
  return l && (!l.hidden || ctx.canEdit) ? l : undefined;
}
async function itemOf(ctx: Awaited<ReturnType<typeof needLogin>>, itemId: number) {
  const it = getDb().select().from(listItems).where(and(eq(listItems.id, itemId), eq(listItems.deleted, false))).get();
  return it && (await listOf(ctx, it.listId)) ? it : null;
}

export const addListItem = audited("addListItem", async (listId: number, fd: FormData): Promise<Result> => {
  const ctx = await needLogin();
  if (!(await listOf(ctx, listId))) return fail("Liste nicht gefunden.");
  const text = str(fd, "text").slice(0, ITEM_MAX), spec = str(fd, "spec").slice(0, 40);
  if (!text) return fail("Bitte etwas eingeben.");
  getDb().insert(listItems).values({ listId, ...newItem(ctx.family.id, text, spec) }).run();
  syncListSoon(listId);
  refresh();
  return ok;
});

/** Eintrag bearbeiten. Bei Bring!-Einträgen wird eine Umbenennung als "alten entfernen, neuen anlegen" übertragen. */
export const updateListItem = audited("updateListItem", async (itemId: number, fd: FormData): Promise<Result> => {
  const ctx = await needLogin();
  const it = await itemOf(ctx, itemId);
  if (!it) return fail("Eintrag nicht gefunden.");
  const text = str(fd, "text").slice(0, ITEM_MAX), spec = str(fd, "spec").slice(0, 40), catRaw = str(fd, "category");
  if (!text) return fail("Bitte einen Namen eingeben.");
  if (catRaw && !isCategory(catRaw)) return fail("Unbekannte Kategorie.");
  const category = catRaw || categoryFor(ctx.family.id, text);
  if (catRaw && catRaw !== it.category) rememberCategory(ctx.family.id, text, catRaw);
  const db = getDb();
  db.transaction((tx) => {
    if (text !== it.text && it.bringUuid) {
      tx.update(listItems).set({ deleted: true }).where(eq(listItems.id, itemId)).run();
      tx.insert(listItems).values({ listId: it.listId, text, spec, checked: it.checked, category }).run();
    } else tx.update(listItems).set({ text, spec, category }).where(eq(listItems.id, itemId)).run();
  });
  syncListSoon(it.listId);
  refresh();
  return ok;
});

export const toggleListItem = audited("toggleListItem", async (itemId: number): Promise<Result> => {
  const ctx = await needLogin();
  const it = await itemOf(ctx, itemId);
  if (!it) return fail("Eintrag nicht gefunden.");
  getDb().update(listItems).set({ checked: !it.checked }).where(eq(listItems.id, itemId)).run();
  syncListSoon(it.listId);
  refresh();
  return ok;
});

function dropItems(ids: number[]) {
  const db = getDb();
  for (const id of ids) {
    const it = db.select().from(listItems).where(eq(listItems.id, id)).get();
    if (!it) continue;
    // Mit Bring!-Verknüpfung erst beim nächsten Abgleich endgültig löschen
    if (it.bringUuid) db.update(listItems).set({ deleted: true }).where(eq(listItems.id, id)).run();
    else db.delete(listItems).where(eq(listItems.id, id)).run();
  }
}

export const deleteListItem = audited("deleteListItem", async (itemId: number): Promise<Result> => {
  const ctx = await needLogin();
  const it = await itemOf(ctx, itemId);
  if (!it) return fail("Eintrag nicht gefunden.");
  dropItems([itemId]);
  syncListSoon(it.listId);
  refresh();
  return ok;
});

export const clearCheckedItems = audited("clearCheckedItems", async (listId: number): Promise<Result> => {
  const ctx = await needLogin();
  if (!(await listOf(ctx, listId))) return fail("Liste nicht gefunden.");
  const rows = getDb().select().from(listItems).where(and(eq(listItems.listId, listId), eq(listItems.checked, true), eq(listItems.deleted, false))).all();
  dropItems(rows.map((r) => r.id));
  syncListSoon(listId);
  refresh();
  return ok;
});

export const saveList = audited("saveList", async (fd: FormData): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const id = Number(fd.get("id")) || 0, title = str(fd, "title");
  if (!title) return fail("Bitte einen Namen eingeben.");
  const sm = str(fd, "sortMode");
  const values = {
    title, emoji: str(fd, "emoji") || null, grouped: fd.get("grouped") === "on",
    sortMode: (sm === "alpha" || sm === "manual" ? sm : "new") as "new" | "alpha" | "manual", hidden: fd.get("hidden") === "on",
  };
  const db = getDb();
  if (id) db.update(lists).set(values).where(and(eq(lists.id, id), eq(lists.familyId, ctx.family.id))).run();
  else db.insert(lists).values({ ...values, familyId: ctx.family.id }).run();
  refresh();
  return ok;
});

/** Eigene Reihenfolge der offenen Einträge einer Liste (per Ziehen). */
export const reorderListItems = audited("reorderListItems", async (listId: number, ids: number[]): Promise<Result> => {
  const ctx = await needLogin();
  const list = await listOf(ctx, listId);
  if (!list) return fail("Liste nicht gefunden.");
  if (list.sortMode !== "manual") return fail("Die Liste ist nicht auf eigene Reihenfolge gestellt.");
  const wanted = [...new Set(ids)].filter((n) => Number.isInteger(n));
  const db = getDb();
  const rows = db.select({ id: listItems.id }).from(listItems).where(and(inArray(listItems.id, wanted), eq(listItems.listId, listId), eq(listItems.deleted, false))).all();
  if (rows.length !== wanted.length) return fail("Ein Eintrag ist nicht mehr in der Liste.");
  db.transaction((tx) => { wanted.forEach((id, i) => tx.update(listItems).set({ sortOrder: i + 1 }).where(eq(listItems.id, id)).run()); });
  refresh();
  return ok;
});

export const deleteList = audited("deleteList", async (id: number): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const db = getDb();
  db.transaction((tx) => {
    tx.update(lists).set({ active: false }).where(and(eq(lists.id, id), eq(lists.familyId, ctx.family.id))).run();
    tx.delete(bringLinks).where(eq(bringLinks.listId, id)).run(); // Bring!-Liste bleibt unverändert
  });
  refresh();
  return ok;
});

// ============ Bring! ============
export const connectBring = audited("connectBring", async (fd: FormData): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const email = str(fd, "email").toLowerCase(), password = String(fd.get("password") ?? "");
  if (!email || !password) return fail("Bitte E-Mail und Passwort von Bring! eingeben.");
  try {
    const s = await bringLogin(email, password);
    const db = getDb();
    const values = { email, passwordEnc: encrypt(password), userUuid: s.uuid, name: s.name, status: "ok" as const, lastError: null };
    const existing = db.select().from(bringAccounts).where(eq(bringAccounts.familyId, ctx.family.id)).get();
    const acc = existing
      ? db.update(bringAccounts).set(values).where(eq(bringAccounts.id, existing.id)).returning().get()
      : db.insert(bringAccounts).values({ ...values, familyId: ctx.family.id }).returning().get();
    db.update(bringAccounts).set({ listsJson: JSON.stringify(await loadBringLists(acc)) }).where(eq(bringAccounts.id, acc.id)).run();
  } catch (e) {
    return fail(explain(e, "Bring!"));
  }
  refresh();
  return ok;
});

export async function refreshBringLists(): Promise<Result> {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const db = getDb();
  const acc = db.select().from(bringAccounts).where(eq(bringAccounts.familyId, ctx.family.id)).get();
  if (!acc) return fail("Kein Bring!-Konto verbunden.");
  try {
    db.update(bringAccounts).set({ listsJson: JSON.stringify(await loadBringLists(acc)) }).where(eq(bringAccounts.id, acc.id)).run();
  } catch (e) {
    return fail(explain(e, "Bring!"));
  }
  refresh();
  return ok;
}

export const disconnectBring = audited("disconnectBring", async (): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const db = getDb();
  const acc = db.select().from(bringAccounts).where(eq(bringAccounts.familyId, ctx.family.id)).get();
  if (acc) {
    db.transaction((tx) => {
      tx.delete(bringLinks).where(eq(bringLinks.accountId, acc.id)).run();
      tx.delete(bringAccounts).where(eq(bringAccounts.id, acc.id)).run();
    });
  }
  refresh();
  return ok;
});

export const linkBringList = audited("linkBringList", async (fd: FormData): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const db = getDb();
  const acc = db.select().from(bringAccounts).where(eq(bringAccounts.familyId, ctx.family.id)).get();
  if (!acc) return fail("Kein Bring!-Konto verbunden.");
  const uuid = str(fd, "bringList");
  const bl = (JSON.parse(acc.listsJson) as { uuid: string; name: string }[]).find((l) => l.uuid === uuid);
  if (!bl) return fail("Bitte eine Bring!-Liste wählen.");
  if (db.select().from(bringLinks).where(eq(bringLinks.bringListUuid, uuid)).get()) return fail("Diese Bring!-Liste ist schon verknüpft.");
  const target = str(fd, "target");
  let listId: number;
  if (target === "new") {
    listId = db.insert(lists).values({ familyId: ctx.family.id, title: bl.name, emoji: "🛒" }).returning().get().id;
  } else {
    listId = Number(target);
    if (!(await listOf(ctx, listId))) return fail("Liste nicht gefunden.");
    if (db.select().from(bringLinks).where(eq(bringLinks.listId, listId)).get()) return fail("Diese Liste ist schon mit Bring! verknüpft.");
  }
  const link = db.insert(bringLinks).values({ listId, accountId: acc.id, bringListUuid: uuid, bringListName: bl.name }).returning().get();
  const err = await syncLink(link.id); // erster Abgleich gleich jetzt
  refresh();
  return err ? fail(`Verknüpft, aber der erste Abgleich ist fehlgeschlagen: ${err}`) : ok;
});

export const unlinkBringList = audited("unlinkBringList", async (linkId: number): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const db = getDb();
  const link = db.select().from(bringLinks).where(eq(bringLinks.id, linkId)).get();
  if (link) {
    db.transaction((tx) => {
      tx.delete(bringLinks).where(eq(bringLinks.id, linkId)).run();
      // Die Einträge bleiben, verlieren aber die Verbindung zu Bring!
      tx.delete(listItems).where(and(eq(listItems.listId, link.listId), eq(listItems.deleted, true))).run();
      tx.update(listItems).set({ bringUuid: null, bringState: null }).where(eq(listItems.listId, link.listId)).run();
    });
  }
  refresh();
  return ok;
});

export async function syncBringNow(linkId: number): Promise<Result> {
  const ctx = await needLogin();
  const link = getDb().select().from(bringLinks).where(eq(bringLinks.id, linkId)).get();
  if (!link || !(await listOf(ctx, link.listId))) return fail("Verknüpfung nicht gefunden.");
  const err = await syncLink(linkId);
  refresh();
  return err ? fail(err) : ok;
}

// ============ Ansicht (zentral) ============
export const saveViewSettings = audited("saveViewSettings", async (fd: FormData): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const state = str(fd, "state");
  if (!isState(state)) return fail("Bitte ein Bundesland wählen.");
  setSetting("week_mode", str(fd, "weekMode") === "rolling" ? "rolling" : "calendar");
  setSetting("week_back", String(clampBack(fd.get("weekBack"))));
  setSetting("holiday_state", state);
  setSetting("show_holidays", fd.get("showHolidays") === "on" ? "1" : "0");
  const schoolOn = fd.get("showSchoolHolidays") === "on";
  setSetting("show_school_holidays", schoolOn ? "1" : "0");
  let warn = "";
  if (schoolOn) {
    const r = await ensureSchoolHolidays(state, nowIn(ctx.tz).date, schoolFetchedAt(state) === 0);
    if (!r.ok) warn = `Gespeichert, aber die Schulferien konnten nicht geladen werden (${r.error}). Es wird später automatisch erneut versucht.`;
  }
  refresh();
  return warn ? fail(warn) : ok;
});

// ============ Terminsuche ============
export type SearchHit = { key: string; date: string; title: string; emoji: string | null; when: string; place: string | null; who: string; holiday: boolean; hidden: boolean };

/** Sucht in Titel, Ort, Original-Titel und Personennamen. Zuerst kommende Termine, danach die zurückliegenden. */
export async function searchEvents(query: string): Promise<SearchHit[]> {
  const ctx = await needLogin();
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const today = nowIn(ctx.tz).date;
  const from = addDays(today, -90), to = addDays(today, 400);
  const view = getViewSettings();
  const names = (ids: number[]) => ids.map((id) => ctx.people.find((p) => p.id === id)?.name).filter(Boolean) as string[];
  const items = [...loadCalItems(ctx, from, to), ...allHolidayItems(from, to, view)]
    .filter((e) => ctx.filterId === null || e.personIds.length === 0 || e.personIds.includes(ctx.filterId));
  const hits: SearchHit[] = [];
  for (const e of items) {
    const hay = [e.title, e.rawTitle ?? "", e.location ?? "", ...names(e.personIds)].join(" ").toLowerCase();
    if (!hay.includes(q)) continue;
    let date = e.date;
    if (e.repeat !== "none") { // nächstes Vorkommen ab heute
      let found = "";
      for (let i = 0; i <= 400 && !found; i++) { const d = addDays(today, i); if (occursOn(e, d)) found = d; }
      if (!found) continue;
      date = found;
    } else if (e.endDate && e.endDate >= today && e.date < today) date = today; // laufender mehrtägiger Termin
    if (date < from || date > to) continue;
    hits.push({
      key: e.key, date, title: e.title, emoji: e.emoji, holiday: !!e.holiday, hidden: !!e.hidden, place: e.location,
      when: e.allDay ? "ganztägig" : `${e.startTime}–${e.endTime}`, who: names(e.personIds).join(", ") || (e.holiday ? "" : "Ganze Familie"),
    });
  }
  const up = hits.filter((h) => h.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  const past = hits.filter((h) => h.date < today).sort((a, b) => b.date.localeCompare(a.date));
  return [...up, ...past].slice(0, 40);
}

// ============ Stundenplan ============
export const saveLesson = audited("saveLesson", async (fd: FormData): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const db = getDb();
  const id = Number(fd.get("id")) || 0;
  const personId = Number(fd.get("personId"));
  if (!ctx.people.some((p) => p.id === personId)) return fail("Bitte eine Person wählen.");
  const subject = str(fd, "subject");
  if (!subject) return fail("Bitte ein Fach oder einen Titel eingeben.");
  const startTime = str(fd, "startTime"), endTime = str(fd, "endTime");
  if (!isTime(startTime) || !isTime(endTime)) return fail("Bitte Beginn und Ende angeben.");
  if (toMin(endTime) <= toMin(startTime)) return fail("Das Ende muss nach dem Beginn liegen.");
  const days = [...new Set(fd.getAll("day").map(Number).filter((d) => d >= 1 && d <= 7))].sort();
  if (!days.length) return fail("Bitte mindestens einen Wochentag wählen.");
  const base = { familyId: ctx.family.id, personId, startTime, endTime, subject, emoji: str(fd, "emoji") || null, room: str(fd, "room") || null, note: str(fd, "note") || null, bring: parseBring(str(fd, "bring")).join(", ") || null };
  db.transaction((tx) => {
    let rest = days;
    if (id) {
      const own = tx.select().from(timetable).where(and(eq(timetable.id, id), eq(timetable.familyId, ctx.family.id))).get();
      if (!own) return;
      // Bearbeiten: bleibt der Wochentag gewählt, behält die Stunde ihn, weitere Tage werden als Kopien angelegt
      const keep = days.includes(own.weekday) ? own.weekday : days[0];
      tx.update(timetable).set({ ...base, weekday: keep }).where(eq(timetable.id, id)).run();
      rest = days.filter((d) => d !== keep);
    }
    for (const weekday of rest) tx.insert(timetable).values({ ...base, weekday }).run();
  });
  refresh();
  return ok;
});

export const deleteLesson = audited("deleteLesson", async (id: number): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  getDb().delete(timetable).where(and(eq(timetable.id, id), eq(timetable.familyId, ctx.family.id))).run();
  refresh();
  return ok;
});

// ============ Erinnerungen und Push ============
export const saveNotifyPrefs = audited("saveNotifyPrefs", async (fd: FormData): Promise<Result> => {
  const ctx = await needLogin();
  const min = Math.round(Number(fd.get("remEventMin")));
  const remEventMin = Number.isFinite(min) && min >= 0 && min <= 2880 ? min : 30;
  getDb().update(users).set({ remEventMin, remApprovals: fd.get("remApprovals") === "on" }).where(eq(users.id, ctx.user.id)).run();
  refresh();
  return ok;
});

/** Dieses Gerät für Push anmelden (Daten kommen aus dem Browser: PushSubscription.toJSON()). */
export async function savePushSubscription(sub: { endpoint?: string; keys?: { p256dh?: string; auth?: string } }, device: string): Promise<Result> {
  const ctx = await needLogin();
  const endpoint = String(sub.endpoint ?? ""), p256dh = String(sub.keys?.p256dh ?? ""), auth = String(sub.keys?.auth ?? "");
  if (!/^https:\/\//.test(endpoint) || !p256dh || !auth) return fail("Das Gerät hat keine gültige Push-Anmeldung geliefert.");
  const db = getDb();
  db.insert(pushSubscriptions).values({ userId: ctx.user.id, endpoint, p256dh, auth, device: device.slice(0, 120) })
    .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: { userId: ctx.user.id, p256dh, auth, device: device.slice(0, 120) } }).run();
  refresh();
  return ok;
}

export async function removePushSubscription(endpoint: string): Promise<Result> {
  const ctx = await needLogin();
  getDb().delete(pushSubscriptions).where(and(eq(pushSubscriptions.endpoint, endpoint), eq(pushSubscriptions.userId, ctx.user.id))).run();
  refresh();
  return ok;
}

/** Öffentlicher VAPID-Schlüssel für die Anmeldung im Browser. */
export async function getPushKey(): Promise<string> {
  await needLogin();
  return publicPushKey();
}

export async function sendTestPush(): Promise<Result> {
  const ctx = await needLogin();
  const n = await pushToUser(ctx.user.id, { title: "Heimathafen", body: "Die Benachrichtigungen funktionieren. 🎉", url: ctx.canEdit ? "/verwaltung?tab=geraet" : "/konto", tag: "test" });
  if (n === 0) return fail("Für dich ist noch kein Gerät angemeldet. Bitte zuerst „Auf diesem Gerät aktivieren“ antippen.");
  return ok;
}

export async function markNotificationsRead(ids?: number[]): Promise<Result> {
  const ctx = await needLogin();
  const db = getDb();
  const where = ids?.length
    ? and(eq(notifications.userId, ctx.user.id), isNull(notifications.readAt), inArray(notifications.id, ids))
    : and(eq(notifications.userId, ctx.user.id), isNull(notifications.readAt));
  db.update(notifications).set({ readAt: Date.now() }).where(where).run();
  refresh();
  return ok;
}


// ============ Morgenansicht ============
export const saveMorningSettings = audited("saveMorningSettings", async (fd: FormData): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const start = str(fd, "start"), end = str(fd, "end");
  if (!isTime(start) || !isTime(end)) return fail("Bitte Beginn und Ende angeben.");
  if (toMin(end) <= toMin(start)) return fail("Das Ende muss nach dem Beginn liegen.");
  setSetting("morning_on", fd.get("on") === "on" ? "1" : "0");
  setSetting("morning_start", start);
  setSetting("morning_end", end);
  setSetting("morning_weekend", fd.get("weekend") === "on" ? "1" : "0");
  const lat = Number(fd.get("lat")), lon = Number(fd.get("lon"));
  if (str(fd, "place") && Number.isFinite(lat) && Number.isFinite(lon) && fd.get("lat") !== "" && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
    setSetting("weather_place", str(fd, "place").slice(0, 80)); setSetting("weather_lat", String(lat)); setSetting("weather_lon", String(lon));
  } else if (!str(fd, "place")) {
    deleteSetting("weather_place"); deleteSetting("weather_lat"); deleteSetting("weather_lon");
  }
  refresh();
  return ok;
});

export async function findPlaces(q: string): Promise<{ places: Place[] } | { error: string }> {
  const ctx = await needEdit();
  if (!ctx) return { error: LOCKED.error };
  const name = q.trim();
  if (name.length < 2) return { places: [] };
  try { return { places: await searchPlaces(name) }; } catch { return { error: "Die Ortssuche ist gerade nicht erreichbar. Prüfe die Internetverbindung des Servers." }; }
}

/** Packliste abhaken (zählt nur für den Tag). */
export const togglePack = audited("togglePack", async (personId: number, date: string, item: string): Promise<Result> => {
  const ctx = await needLogin();
  if (!isDate(date)) return fail("Ungültiges Datum.");
  if (!ctx.people.some((p) => p.id === personId)) return fail("Person nicht gefunden.");
  const today = nowIn(ctx.tz).date;
  if (date !== today && date !== addDays(today, 1)) return fail("Nur für heute und morgen."); // morgen: abends schon packen
  const it = item.trim().slice(0, 40);
  if (!it) return fail("Ungültig.");
  const db = getDb();
  const ex = db.select().from(packChecks).where(and(eq(packChecks.personId, personId), eq(packChecks.date, date), eq(packChecks.item, it))).get();
  if (ex) db.delete(packChecks).where(eq(packChecks.id, ex.id)).run();
  else db.insert(packChecks).values({ personId, date, item: it }).onConflictDoNothing().run();
  refresh();
  return ok;
});


// ============ Bereit für morgen? ============
export const saveEveningSettings = audited("saveEveningSettings", async (fd: FormData): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const start = str(fd, "start"), end = str(fd, "end");
  if (!isTime(start) || !isTime(end)) return fail("Bitte Beginn und Ende angeben.");
  if (toMin(end) <= toMin(start)) return fail("Das Ende muss nach dem Beginn liegen.");
  setSetting("evening_on", fd.get("on") === "on" ? "1" : "0");
  setSetting("evening_start", start);
  setSetting("evening_end", end);
  setSetting("evening_weekend", fd.get("weekend") === "on" ? "1" : "0");
  refresh();
  return ok;
});

// ============ Effekte ============
export const saveEffectSettings = audited("saveEffectSettings", async (fd: FormData): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const next = Object.fromEntries(EFFECTS.map(([k]) => [k, Object.fromEntries(AUDIENCES.map(([a]) => [a, fd.get(`${k}.${a}`) === "on"]))]));
  setSetting("effects", JSON.stringify(next));
  refresh();
  return ok;
});

// ============ Familien-Tafel ============
export const saveBoardSettings = audited("saveBoardSettings", async (fd: FormData): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  setSetting("board_on", fd.get("on") === "on" ? "1" : "0");
  setSetting("board_back", String(clampInt(fd.get("backMin"), 0, 60, 1)));
  setSetting("board_seconds", String(clampInt(fd.get("boardSec"), 10, 600, 60)));
  setSetting("board_photo_seconds", String(clampInt(fd.get("photoSec"), 10, 600, 60)));
  refresh();
  return ok;
});

// ============ Fotorahmen und Ruhemodus ============
export const saveFrameSettings = audited("saveFrameSettings", async (fd: FormData): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const start = str(fd, "sleepStart"), end = str(fd, "sleepEnd");
  if (!isTime(start) || !isTime(end)) return fail("Bitte Beginn und Ende der Ruhezeit angeben.");
  setSetting("frame_on", fd.get("frameOn") === "on" ? "1" : "0");
  setSetting("frame_idle", String(clampInt(fd.get("idleMin"), 1, 120, 5)));
  setSetting("frame_seconds", String(clampInt(fd.get("seconds"), 5, 300, 15)));
  setSetting("sleep_on", fd.get("sleepOn") === "on" ? "1" : "0");
  setSetting("sleep_start", start);
  setSetting("sleep_end", end);
  setSetting("sleep_mode", str(fd, "sleepMode") === "black" ? "black" : "clock");
  const folder = safeSubfolder(str(fd, "folder"));
  if (folder === null) return fail("Der Unterordner ist ungültig. Bitte nur einen relativen Pfad wie „Familie/2025“ angeben.");
  const source = str(fd, "source");
  if (source === "immich" && !immichConfig()) return fail("Immich ist noch nicht verbunden. Bitte zuerst unter „Verbindungen“ einrichten.");
  setSetting("frame_source", source === "folder" || source === "immich" ? source : "upload");
  setSetting("frame_folder", folder);
  if (source === "folder") await folderScan(folder, true);
  if (source === "immich") syncImmich().catch((e) => console.error("Immich-Abgleich fehlgeschlagen:", e));
  refresh();
  return ok;
});

const MAX_FRAME_PHOTOS = 300;
/** Ein Foto pro Aufruf (der Browser schickt mehrere nacheinander, so bleibt jede Anfrage klein). */
export const addFramePhoto = audited("addFramePhoto", async (fd: FormData): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const file = fd.get("photo");
  if (!(file instanceof File) || file.size === 0) return fail("Keine Datei erhalten.");
  if (file.size > 8_000_000) return fail(`„${file.name.slice(0, 40)}“ ist größer als 8 MB.`);
  const db = getDb();
  if (db.select().from(framePhotos).where(eq(framePhotos.familyId, ctx.family.id)).all().length >= MAX_FRAME_PHOTOS) return fail(`Es sind höchstens ${MAX_FRAME_PHOTOS} Fotos möglich.`);
  let name: string;
  try { name = await storeFramePhoto(Buffer.from(await file.arrayBuffer())); } catch { return fail(`„${file.name.slice(0, 40)}“ konnte nicht gelesen werden. Bitte JPG, PNG oder WebP nehmen.`); }
  if (!db.select().from(framePhotos).where(and(eq(framePhotos.familyId, ctx.family.id), eq(framePhotos.image, name))).get())
    db.insert(framePhotos).values({ familyId: ctx.family.id, image: name }).run();
  refresh();
  return ok;
});

export const deleteFramePhoto = audited("deleteFramePhoto", async (id: number): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const db = getDb();
  const row = db.select().from(framePhotos).where(and(eq(framePhotos.id, id), eq(framePhotos.familyId, ctx.family.id))).get();
  if (!row) return fail("Das Foto wurde nicht gefunden.");
  db.delete(framePhotos).where(eq(framePhotos.id, id)).run();
  // Datei nur löschen, wenn niemand sonst sie nutzt (gleiche Datei kann auch ein anderer Eintrag meinen)
  if (!db.select().from(framePhotos).where(eq(framePhotos.image, row.image)).get()) removeImage(row.image);
  refresh();
  return ok;
});
