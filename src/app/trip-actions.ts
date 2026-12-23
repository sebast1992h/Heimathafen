"use server";

import { audited } from "@/lib/audit";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { listItems, pets, tripBags, tripGear, tripGearTypes, tripItems, trips, tripTravelers, type Trip, type TripItem } from "@/db/schema";
import { getContext, type Ctx } from "@/lib/auth";
import { parseIds } from "@/lib/backlog";
import { putOnShoppingList } from "@/lib/shopping";
import { dropPackTasks, savePackTasks, syncPackTasks } from "@/lib/trip-task";
import { COLOR_KEYS } from "@/lib/colors";
import { addDays, isDate, nowIn } from "@/lib/dates";
import { listPets } from "@/lib/pets";
import { canRestore, countItems, dropPlan, generate, isPhase, isWeatherKey, normName, tripDays, tripState } from "@/lib/trip-core";
import { bagFor, copiedItems, findEvent, getTrip, insertItems, itemsOf, listBags, listGear, listTrips, listTripCategories, listTripTypes, planTripUpdate, refOf, travelersOf, tripInput, weatherItems, type TripDraft } from "@/lib/trips";
import type { Result } from "@/lib/types";

const ok = { ok: true } as const;
const fail = (error: string) => ({ error });
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const refresh = () => revalidatePath("/", "layout");
const LOCKED = fail("Zum Bearbeiten bitte erst entsperren (Schloss oben rechts).");
const MAX_DAYS = 370;

async function needLogin() {
  const ctx = await getContext();
  if (!ctx) redirect("/login");
  return ctx;
}
async function needEdit() {
  const ctx = await needLogin();
  return ctx.canEdit ? ctx : null;
}

/** Packliste der Familie, die noch geändert werden darf (nicht im Archiv). */
function openTrip(ctx: Ctx, id: number): Trip | { error: string } {
  const t = getTrip(ctx.family.id, id);
  if (!t) return fail("Packliste nicht gefunden.");
  return tripState(t, nowIn(ctx.tz).date) === "archive" ? fail("Diese Packliste ist im Archiv.") : t;
}
function openItem(ctx: Ctx, id: number): { item: TripItem; trip: Trip } | { error: string } {
  const item = getDb().select().from(tripItems).where(and(eq(tripItems.id, id), eq(tripItems.dismissed, false))).get();
  if (!item) return fail("Eintrag nicht gefunden.");
  const trip = openTrip(ctx, item.tripId);
  return "error" in trip ? trip : { item, trip };
}

// ============ Reise anlegen und ändern ============
const valid = (d: string) => isDate(d) && addDays(d, 0) === d;
type Parsed = TripDraft & { id: number; bagIds: number[] };
/** Liest Zeitraum, Reisearten, Mitreisende und Gepäck; nur Nummern der eigenen Familie zählen. */
function parseTrip(ctx: Ctx, fd: FormData): Parsed | { error: string } {
  const fam = ctx.family.id, id = Number(fd.get("id")) || 0;
  const from = str(fd, "from"), to = str(fd, "to") || from;
  if (!valid(from) || !valid(to)) return fail("Bitte Beginn und Ende wählen.");
  if (to < from) return fail("Das Ende liegt vor dem Beginn.");
  if (tripDays(from, to) > MAX_DAYS) return fail("Die Reise ist zu lang.");
  const nums = (k: string) => [...new Set(fd.getAll(k).map(Number))];
  const pick = (k: string, rows: { id: number }[]) => nums(k).filter((n) => rows.some((r) => r.id === n));
  const userIds = pick("userId", ctx.people);
  if (!userIds.length) return fail("Bitte wählen, wer mitkommt.");
  return { id, from, to, userIds, petIds: pick("petId", listPets(fam)), typeIds: pick("typeId", listTripTypes(fam)), bagIds: pick("bagId", listBags(fam)) };
}

export type TripPreview = { total: number; before: number; pack: number; last: number; copied: number; update: { add: string[]; qty: number; remove: string[] } | null };
/** Was käme heraus? Ändert nichts. */
export async function previewTrip(fd: FormData): Promise<{ preview: TripPreview } | { error: string }> {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const d = parseTrip(ctx, fd);
  if ("error" in d) return d;
  const items = generate(listGear(ctx.family.id), tripInput(ctx.family.id, ctx.people, d));
  const c = (p: "before" | "pack" | "last") => countItems(items.map((i) => ({ checked: false, phase: i.phase })), p).total;
  let update: TripPreview["update"] = null;
  if (d.id) {
    if (!getTrip(ctx.family.id, d.id)) return fail("Packliste nicht gefunden.");
    const u = planTripUpdate(d.id, items);
    const names = u.remove.length ? getDb().select({ n: tripItems.name }).from(tripItems).where(inArray(tripItems.id, u.remove)).all().map((r) => r.n) : [];
    update = { add: u.add.map((i) => i.name), qty: u.qty.length, remove: names };
  }
  const src = !d.id && getTrip(ctx.family.id, Number(fd.get("copyFrom"))), copied = src ? copiedItems(src.id, d, items).length : 0;
  return { preview: { total: items.length, before: c("before"), pack: c("pack"), last: c("last"), copied, update } };
}

export const saveTrip = audited("saveTrip", async (fd: FormData): Promise<{ ok: true; id: number } | { error: string }> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const db = getDb(), fam = ctx.family.id, today = nowIn(ctx.tz).date;
  const title = str(fd, "title").slice(0, 60);
  if (!title) return fail("Bitte einen Namen eingeben.");
  const d = parseTrip(ctx, fd);
  if ("error" in d) return d;
  if (!d.id && d.to < today) return fail("Der Zeitraum liegt in der Vergangenheit.");
  if (d.id) { const t = openTrip(ctx, d.id); if ("error" in t) return t; }
  const bags = listBags(fam);
  const emoji = str(fd, "emoji").slice(0, 8) || listTripTypes(fam).find((t) => d.typeIds.includes(t.id))?.emoji || "🧳";
  const lat = Number(str(fd, "lat") || NaN), lon = Number(str(fd, "lon") || NaN), place = str(fd, "place").slice(0, 80) || null;
  const spot = place && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : { lat: null, lon: null };
  const values = { title, emoji, fromDate: d.from, toDate: d.to, placeName: place, ...spot, typeIds: d.typeIds.join(","), bagIds: d.bagIds.join(",") };
  const link = !d.id && str(fd, "link") ? findEvent(fam, str(fd, "link")) : null;
  if (!d.id && str(fd, "link") && !link) return fail("Der Termin wurde nicht gefunden. Bitte im Kalender noch einmal öffnen.");
  const linked = link ? { eventId: link.eventId, googleSourceId: link.google?.sourceId ?? null, googleEventId: link.google?.googleId ?? null } : {};
  if (link && listTrips(fam).some((t) => refOf(t) === str(fd, "link"))) return fail("Zu diesem Termin gibt es schon eine Packliste.");
  const desired = generate(listGear(fam), tripInput(fam, ctx.people, d));
  const src = d.id ? undefined : getTrip(fam, Number(fd.get("copyFrom")));
  const own = src ? copiedItems(src.id, d, desired) : [];
  const id = db.transaction((tx) => {
    let tid = d.id;
    if (tid) {
      const plan = planTripUpdate(tid, desired);
      tx.update(trips).set(values).where(eq(trips.id, tid)).run();
      tx.delete(tripTravelers).where(eq(tripTravelers.tripId, tid)).run();
      if (plan.remove.length) tx.delete(tripItems).where(inArray(tripItems.id, plan.remove)).run();
      for (const q of plan.qty) tx.update(tripItems).set({ qty: q.qty }).where(eq(tripItems.id, q.id)).run();
      insertItems(tx, tid, plan.add, bags, d.bagIds);
      // Gepäckstück bleibt zu Hause: Einträge stehen wieder ohne da
      for (const i of tx.select().from(tripItems).where(eq(tripItems.tripId, tid)).all())
        if (i.bagId && !d.bagIds.includes(i.bagId)) tx.update(tripItems).set({ bagId: null }).where(eq(tripItems.id, i.id)).run();
    } else {
      const colors = COLOR_KEYS.filter((c) => c !== "grey");
      tid = tx.insert(trips).values({ ...values, ...linked, familyId: fam, colorKey: colors[(listTrips(fam).length + 5) % colors.length] }).returning().get().id;
      insertItems(tx, tid, desired, bags, d.bagIds);
      for (const i of own) tx.insert(tripItems).values({
        tripId: tid, name: i.name, categoryId: i.categoryId, qty: i.qty, phase: i.phase, userId: i.userId, petId: i.petId, origin: "manual", byChild: i.byChild,
        bagId: i.bagId && d.bagIds.includes(i.bagId) ? i.bagId : i.phase === "before" ? null : bagFor(bags, d.bagIds, i.userId),
      }).run();
    }
    for (const userId of d.userIds) tx.insert(tripTravelers).values({ tripId: tid, userId }).run();
    for (const petId of d.petIds) tx.insert(tripTravelers).values({ tripId: tid, petId }).run();
    const points = Math.round(Number(fd.get("taskPoints") || 5)), wish = str(fd, "taskDate"), dayBefore = addDays(d.from, -1);
    savePackTasks(tx, { id: tid, familyId: fam, title }, {
      userIds: fd.getAll("taskUser").map(Number).filter((n) => d.userIds.includes(n) && ctx.people.some((p) => p.id === n && p.role === "child")),
      date: valid(wish) && wish >= today && wish <= d.from ? wish : dayBefore < today ? today : dayBefore, points: points >= 0 && points <= 100 ? points : 5,
    }, today);
    return tid;
  });
  await syncPackTasks(ctx, id);
  refresh();
  return { ok: true, id };
});

export const deleteTrip = audited("deleteTrip", async (id: number): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  if (!getTrip(ctx.family.id, id)) return fail("Packliste nicht gefunden.");
  getDb().transaction((tx) => {
    tx.delete(tripItems).where(eq(tripItems.tripId, id)).run();
    tx.delete(tripTravelers).where(eq(tripTravelers.tripId, id)).run();
    tx.delete(trips).where(eq(trips.id, id)).run();
    dropPackTasks(tx, id);
  });
  refresh();
  return ok;
});

// ============ Rückblick und Archiv ============
export type ReviewInput = { unused: number[]; drop: number[]; add: { name: string; scope: "once" | "each"; typeId: number }[] };
/** Rückblick speichern (oder mit leeren Angaben überspringen), danach ist die Reise im Archiv. An den Vorlagen ändert sich nur, was in `drop` und `add` steht. */
export const reviewTrip = audited("reviewTrip", async (id: number, d: ReviewInput): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const db = getDb(), fam = ctx.family.id, trip = getTrip(fam, id);
  if (!trip) return fail("Packliste nicht gefunden.");
  if (trip.toDate >= nowIn(ctx.tz).date) return fail("Den Rückblick gibt es erst nach der Reise.");
  if (trip.reviewedAt) return fail("Der Rückblick ist schon gespeichert.");
  const items = itemsOf(id), unused = new Set(d.unused), typeIds = parseIds(trip.typeIds), types = listTripTypes(fam), gear = listGear(fam);
  const add = d.add.slice(0, 50).map((a) => ({ name: String(a.name).trim().slice(0, 80), scope: a.scope === "each" ? "each" as const : "once" as const, typeId: types.some((t) => t.id === a.typeId) ? a.typeId : 0, always: a.typeId === 0 })).filter((a) => a.name);
  if (add.some((a) => !a.typeId && !a.always)) return fail("Diese Reiseart gibt es nicht mehr. Bitte neu wählen.");
  db.transaction((tx) => {
    for (const i of items) if (i.unused !== unused.has(i.id)) tx.update(tripItems).set({ unused: unused.has(i.id) }).where(eq(tripItems.id, i.id)).run();
    for (const gid of new Set(d.drop)) {
      const g = gear.find((x) => x.id === gid), plan = g && items.some((i) => i.gearId === gid) ? dropPlan(g, typeIds) : null;
      if (!plan) continue;
      tx.delete(tripGearTypes).where(plan === "delete" ? eq(tripGearTypes.gearId, gid) : and(eq(tripGearTypes.gearId, gid), inArray(tripGearTypes.typeId, plan.types))).run();
      if (plan === "delete") tx.delete(tripGear).where(eq(tripGear.id, gid)).run();
    }
    for (const a of add) {
      // Gibt es den Eintrag schon, kommt nur die Reiseart dazu
      const have = tx.select().from(tripGear).where(eq(tripGear.familyId, fam)).all().find((g) => normName(g.name) === normName(a.name) && !g.weather);
      if (have?.always) continue;
      if (have && a.always) { tx.update(tripGear).set({ always: true }).where(eq(tripGear.id, have.id)).run(); tx.delete(tripGearTypes).where(eq(tripGearTypes.gearId, have.id)).run(); continue; }
      const gid = have?.id ?? tx.insert(tripGear).values({ familyId: fam, name: a.name, scope: a.scope, always: a.always }).returning().get().id;
      if (a.typeId) tx.insert(tripGearTypes).values({ gearId: gid, typeId: a.typeId }).onConflictDoNothing().run();
    }
    tx.update(trips).set({ reviewedAt: Date.now() }).where(eq(trips.id, id)).run();
    dropPackTasks(tx, id);
  });
  refresh();
  return ok;
});

/** Von Hand ins Archiv (z. B. abgesagte Reise) oder zurück. */
export const archiveTrip = audited("archiveTrip", async (id: number, archived: boolean): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const trip = getTrip(ctx.family.id, id);
  if (!trip) return fail("Packliste nicht gefunden.");
  if (!archived && !canRestore(trip.toDate, nowIn(ctx.tz).date)) return fail("Die Reise ist schon länger vorbei. Du kannst sie als Kopie neu starten.");
  getDb().transaction((tx) => {
    tx.update(trips).set(archived ? { archivedAt: Date.now() } : { archivedAt: null, reviewedAt: null }).where(eq(trips.id, id)).run();
    if (archived) dropPackTasks(tx, id);
  });
  refresh();
  return ok;
});

// ============ Einträge ============
/** Abhaken darf jeder, auch am Display ohne PIN. Der gewünschte Stand kommt mit, damit zwei Geräte sich nicht gegenseitig umschalten. */
export const checkTripItem = audited("checkTripItem", async (id: number, checked: boolean): Promise<Result> => {
  const ctx = await needLogin();
  const r = openItem(ctx, id);
  if ("error" in r) return r;
  getDb().update(tripItems).set(checked ? { checkedAt: Date.now(), checkedBy: ctx.isDisplay ? ctx.filterId : ctx.user.id } : { checkedAt: null, checkedBy: null }).where(eq(tripItems.id, id)).run();
  await syncPackTasks(ctx, r.trip.id);
  refresh();
  return ok;
});

/** Empfänger aus dem Formular: "u3", "p1" oder "" (für alle). Nur Mitreisende. */
function parseOwner(trip: Trip, v: string): { userId: number | null; petId: number | null } | null {
  const who = travelersOf([trip.id]).get(trip.id)!, n = Number(v.slice(1));
  if (!v) return { userId: null, petId: null };
  if (v[0] === "u" && who.userIds.includes(n)) return { userId: n, petId: null };
  if (v[0] === "p" && who.petIds.includes(n)) return { userId: null, petId: n };
  return null;
}
const parseQty = (v: string) => { const n = Math.round(Number(v || 1)); return n >= 1 && n <= 999 ? n : null; };
const isKid = (ctx: Ctx) => ctx.user.role === "child";

/** Ergänzen darf jeder. Kinder am eigenen Gerät nur für sich selbst. */
export const addTripItem = audited("addTripItem", async (tripId: number, fd: FormData): Promise<Result> => {
  const ctx = await needLogin();
  const trip = openTrip(ctx, tripId);
  if ("error" in trip) return trip;
  const name = str(fd, "name").slice(0, 80), qty = parseQty(str(fd, "qty")), phase = str(fd, "phase"), cat = Number(fd.get("categoryId")) || null;
  if (!name) return fail("Bitte etwas eingeben.");
  if (!qty) return fail("Bitte eine Menge ab 1 eingeben.");
  const owner = parseOwner(trip, str(fd, "owner"));
  if (!owner) return fail("Diese Person kommt nicht mit.");
  if (isKid(ctx) && owner.userId !== ctx.user.id) return fail("Du kannst nur für dich selbst etwas ergänzen.");
  const bags = listBags(ctx.family.id), bagIds = parseIds(trip.bagIds), wanted = Number(fd.get("bagId")) || 0;
  getDb().insert(tripItems).values({
    tripId, name, qty, ...owner, phase: isPhase(phase) ? phase : "pack", origin: "manual", byChild: !ctx.canEdit,
    categoryId: cat && listTripCategories(ctx.family.id).some((c) => c.id === cat) ? cat : null,
    bagId: ctx.canEdit && bagIds.includes(wanted) ? wanted : bags.find((b) => owner.userId && b.userId === owner.userId && bagIds.includes(b.id))?.id ?? null,
  }).run();
  await syncPackTasks(ctx, tripId);
  refresh();
  return ok;
});

export const updateTripItem = audited("updateTripItem", async (id: number, fd: FormData): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const r = openItem(ctx, id);
  if ("error" in r) return r;
  const { item, trip } = r;
  const name = str(fd, "name").slice(0, 80), qty = parseQty(str(fd, "qty")), phase = str(fd, "phase"), cat = Number(fd.get("categoryId")) || null, bag = Number(fd.get("bagId")) || null;
  if (!name) return fail("Bitte einen Namen eingeben.");
  if (!qty) return fail("Bitte eine Menge ab 1 eingeben.");
  if (!isPhase(phase)) return fail("Bitte die Auswahl prüfen.");
  const v = str(fd, "owner"), same = v === (item.userId ? `u${item.userId}` : item.petId ? `p${item.petId}` : "");
  const owner = same ? { userId: item.userId, petId: item.petId } : parseOwner(trip, v);
  if (!owner) return fail("Diese Person kommt nicht mit.");
  const edited = item.edited || name !== item.name || qty !== item.qty || phase !== item.phase || !same;
  getDb().update(tripItems).set({
    name, qty, phase, ...owner, edited,
    categoryId: cat && listTripCategories(ctx.family.id).some((c) => c.id === cat) ? cat : null, bagId: bag && parseIds(trip.bagIds).includes(bag) ? bag : null,
  }).where(eq(tripItems.id, id)).run();
  await syncPackTasks(ctx, trip.id);
  refresh();
  return ok;
});

/** Eltern entfernen alles, alle anderen nur ohne Bearbeitungsrecht Ergänztes (Kinder nur Eigenes). */
export const removeTripItem = audited("removeTripItem", async (id: number): Promise<Result> => {
  const ctx = await needLogin();
  const r = openItem(ctx, id);
  if ("error" in r) return r;
  const { item } = r;
  if (!ctx.canEdit && (!item.byChild || (isKid(ctx) && item.userId !== ctx.user.id))) return fail("Das kann nur ein Elternteil entfernen.");
  // Einträge aus Vorlagen nur ausblenden, sonst kämen sie bei der nächsten Änderung der Reise zurück
  if (item.origin === "manual") getDb().delete(tripItems).where(eq(tripItems.id, id)).run();
  else getDb().update(tripItems).set({ dismissed: true }).where(eq(tripItems.id, id)).run();
  await syncPackTasks(ctx, r.trip.id);
  refresh();
  return ok;
});

export const moveToBag = audited("moveToBag", async (id: number, bagId: number | null): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const r = openItem(ctx, id);
  if ("error" in r) return r;
  if (bagId !== null && !parseIds(r.trip.bagIds).includes(bagId)) return fail("Dieses Gepäckstück kommt nicht mit.");
  getDb().update(tripItems).set({ bagId }).where(eq(tripItems.id, id)).run();
  refresh();
  return ok;
});

/** „Fehlt“: auf die Einkaufsliste setzen (und damit zu Bring!). Darf jeder, wie bei den Listen. */
export const buyTripItem = audited("buyTripItem", async (id: number): Promise<Result> => {
  const ctx = await needLogin();
  const r = openItem(ctx, id);
  if ("error" in r) return r;
  const { item } = r, db = getDb();
  if (item.listItemId) {
    const l = db.select().from(listItems).where(eq(listItems.id, item.listItemId)).get();
    if (l && !l.deleted && !l.checked) return ok; // steht schon drauf
  }
  const who = item.userId ? ctx.people.find((p) => p.id === item.userId)?.name : item.petId ? db.select().from(pets).where(eq(pets.id, item.petId)).get()?.name : undefined;
  const listItemId = putOnShoppingList(ctx.family.id, item.name, [item.qty > 1 ? `${item.qty}×` : "", who ?? ""].filter(Boolean).join(" "));
  db.update(tripItems).set({ listItemId }).where(eq(tripItems.id, id)).run();
  refresh();
  return ok;
});

// ============ Wettervorschläge ============
export const addWeatherItems = audited("addWeatherItems", async (tripId: number, key: string): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const trip = openTrip(ctx, tripId);
  if ("error" in trip) return trip;
  if (!isWeatherKey(key)) return fail("Unbekanntes Wetter.");
  getDb().transaction((tx) => insertItems(tx, tripId, weatherItems(trip, ctx.people, key), listBags(ctx.family.id), parseIds(trip.bagIds), "weather"));
  await syncPackTasks(ctx, tripId);
  refresh();
  return ok;
});

export const declineWeather = audited("declineWeather", async (tripId: number, key: string): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const trip = openTrip(ctx, tripId);
  if ("error" in trip) return trip;
  if (!isWeatherKey(key)) return fail("Unbekanntes Wetter.");
  getDb().update(trips).set({ weatherOff: [...new Set([...trip.weatherOff.split(",").filter(Boolean), key])].join(",") }).where(eq(trips.id, tripId)).run();
  refresh();
  return ok;
});

// ============ Gepäckstücke ============
export const saveBag = audited("saveBag", async (fd: FormData): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const fam = ctx.family.id, id = Number(fd.get("id")) || 0, name = str(fd, "name").slice(0, 40), uid = Number(fd.get("userId")) || null;
  if (!name) return fail("Bitte einen Namen eingeben.");
  const values = { name, emoji: str(fd, "emoji").slice(0, 8) || "🧳", userId: uid && ctx.people.some((p) => p.id === uid) ? uid : null };
  const db = getDb();
  if (id) {
    if (!listBags(fam).some((b) => b.id === id)) return fail("Gepäckstück nicht gefunden.");
    db.update(tripBags).set(values).where(eq(tripBags.id, id)).run();
  } else {
    const bag = db.insert(tripBags).values({ ...values, familyId: fam }).returning().get();
    // Direkt aus einer Packliste angelegt: kommt auf diese Reise mit und nimmt die Sachen der Person auf
    const trip = Number(fd.get("tripId")) ? openTrip(ctx, Number(fd.get("tripId"))) : null;
    if (trip && !("error" in trip)) db.transaction((tx) => {
      tx.update(trips).set({ bagIds: [...parseIds(trip.bagIds), bag.id].join(",") }).where(eq(trips.id, trip.id)).run();
      if (bag.userId) for (const i of tx.select().from(tripItems).where(and(eq(tripItems.tripId, trip.id), eq(tripItems.userId, bag.userId))).all())
        if (!i.bagId && i.phase !== "before") tx.update(tripItems).set({ bagId: bag.id }).where(eq(tripItems.id, i.id)).run();
    });
  }
  refresh();
  return ok;
});

/** Kommt das Gepäckstück auf diese Reise mit? */
export const toggleTripBag = audited("toggleTripBag", async (tripId: number, bagId: number): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const trip = openTrip(ctx, tripId);
  if ("error" in trip) return trip;
  const bag = listBags(ctx.family.id).find((b) => b.id === bagId);
  if (!bag) return fail("Gepäckstück nicht gefunden.");
  const ids = parseIds(trip.bagIds), on = !ids.includes(bagId);
  getDb().transaction((tx) => {
    tx.update(trips).set({ bagIds: (on ? [...ids, bagId] : ids.filter((x) => x !== bagId)).join(",") }).where(eq(trips.id, tripId)).run();
    for (const i of tx.select().from(tripItems).where(eq(tripItems.tripId, tripId)).all()) {
      if (!on && i.bagId === bagId) tx.update(tripItems).set({ bagId: null }).where(eq(tripItems.id, i.id)).run();
      if (on && bag.userId && i.userId === bag.userId && !i.bagId && i.phase !== "before") tx.update(tripItems).set({ bagId }).where(eq(tripItems.id, i.id)).run();
    }
  });
  refresh();
  return ok;
});

export const deleteBag = audited("deleteBag", async (id: number): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const fam = ctx.family.id;
  if (!listBags(fam).some((b) => b.id === id)) return fail("Gepäckstück nicht gefunden.");
  getDb().transaction((tx) => {
    for (const t of listTrips(fam)) if (parseIds(t.bagIds).includes(id)) tx.update(trips).set({ bagIds: parseIds(t.bagIds).filter((x) => x !== id).join(",") }).where(eq(trips.id, t.id)).run();
    tx.update(tripItems).set({ bagId: null }).where(eq(tripItems.bagId, id)).run();
    tx.delete(tripBags).where(eq(tripBags.id, id)).run();
  });
  refresh();
  return ok;
});
