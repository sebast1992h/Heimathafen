import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { calendarSources, events, extEvents, googleAccounts, tripBags, tripCategories, tripGear, tripGearTypes, tripItems, trips, tripTravelers, tripTypes, type Trip, type TripBag, type TripCategory, type TripItem, type TripType, type User } from "@/db/schema";
import { parseIds } from "./backlog";
import { addDays } from "./dates";
import type { CalItem } from "./cal";
import { listPets } from "./pets";
import { ageGroup, countdownText, COUNTDOWN_DAYS, generate, isGroup, itemKey, normName, planUpdate, type Count, type GearRule, type GenItem, type TripForReminder, type TripInput, type TripUpdate, type WeatherKey } from "./trip-core";
import { SEED_CATEGORIES, SEED_GEAR, SEED_TYPES } from "./trip-seed";

export type Db = ReturnType<typeof getDb>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

// ---- Vorlagen ----
export const listTripTypes = (familyId: number): TripType[] =>
  getDb().select().from(tripTypes).where(eq(tripTypes.familyId, familyId)).orderBy(asc(tripTypes.sortOrder), asc(tripTypes.id)).all();
export const listTripCategories = (familyId: number): TripCategory[] =>
  getDb().select().from(tripCategories).where(eq(tripCategories.familyId, familyId)).orderBy(asc(tripCategories.sortOrder), asc(tripCategories.id)).all();

/** Alle Vorlagen-Einträge der Familie, mit Reisearten und aufgelösten Listenfeldern. */
export function listGear(familyId: number): GearRule[] {
  const db = getDb();
  const rows = db.select().from(tripGear).where(eq(tripGear.familyId, familyId)).orderBy(asc(tripGear.id)).all();
  const links = new Map<number, number[]>();
  for (const l of db.select({ g: tripGearTypes.gearId, t: tripGearTypes.typeId }).from(tripGearTypes).innerJoin(tripGear, eq(tripGear.id, tripGearTypes.gearId)).where(eq(tripGear.familyId, familyId)).all())
    links.set(l.g, [...(links.get(l.g) ?? []), l.t]);
  return rows.map((r) => ({
    id: r.id, name: r.name, categoryId: r.categoryId, scope: r.scope, groups: r.groups.split(",").filter(isGroup), userIds: parseIds(r.userIds),
    species: r.species.split(",").filter(Boolean), petIds: parseIds(r.petIds), amount: r.amount, perDay: r.perDay, maxQty: r.maxQty, phase: r.phase, overnight: r.overnight,
    always: r.always, typeIds: links.get(r.id) ?? [], weather: r.weather,
  }));
}

/** Nur Einträge dieser Familie (Schutz vor fremden Nummern aus dem Browser). */
export function ownGearIds(familyId: number, ids: number[]): number[] {
  const want = [...new Set(ids)].filter((n) => Number.isInteger(n) && n > 0);
  if (!want.length) return [];
  return getDb().select({ id: tripGear.id }).from(tripGear).where(and(eq(tripGear.familyId, familyId), inArray(tripGear.id, want))).all().map((r) => r.id);
}

export const nextSort = (rows: { sortOrder: number }[]) => Math.max(0, ...rows.map((r) => r.sortOrder)) + 1;

/**
 * Legt fehlende Reisearten und Kategorien der Startvorlage an, mit `gear` auch die Einträge.
 * Beliebig oft aufrufbar: Vorhandenes (gleiche Herkunft oder gleicher Name) bleibt, wie es ist.
 */
export function applySeed(familyId: number, gear: boolean): number {
  const types = listTripTypes(familyId), cats = listTripCategories(familyId);
  const have = getDb().select({ key: tripGear.sourceKey, name: tripGear.name }).from(tripGear).where(eq(tripGear.familyId, familyId)).all();
  const keys = new Set(have.map((h) => h.key)), others = new Set(have.filter((h) => !h.key?.startsWith("seed:")).map((h) => normName(h.name)));
  return getDb().transaction((tx) => {
    const find = (rows: { id: number; name: string; sourceKey: string | null }[], key: string, name: string) =>
      (rows.find((r) => r.sourceKey === `seed:${key}`) ?? rows.find((r) => normName(r.name) === normName(name)))?.id;
    let sort = nextSort(types);
    const typeIds = new Map<string, number>(SEED_TYPES.map((t) => [t.key, find(types, t.key, t.name)
      ?? tx.insert(tripTypes).values({ familyId, name: t.name, emoji: t.emoji, sortOrder: sort++, sourceKey: `seed:${t.key}` }).returning().get().id]));
    sort = nextSort(cats);
    const catIds = new Map<string, number>(SEED_CATEGORIES.map((c) => [c.key, find(cats, c.key, c.name)
      ?? tx.insert(tripCategories).values({ familyId, name: c.name, emoji: c.emoji, sortOrder: sort++, sourceKey: `seed:${c.key}` }).returning().get().id]));
    if (!gear) return 0;
    let n = 0;
    for (const g of SEED_GEAR) {
      if (keys.has(`seed:${g.key}`) || others.has(normName(g.name))) continue;
      const id = tx.insert(tripGear).values({
        familyId, name: g.name, categoryId: catIds.get(g.cat) ?? null, scope: g.scope, groups: (g.groups ?? []).join(","), species: (g.species ?? []).join(","),
        amount: g.amount ?? 1, perDay: !!g.perDay, maxQty: g.max ?? null, phase: g.phase ?? "pack", overnight: !!g.overnight, always: !g.types, weather: g.weather ?? null,
        sourceKey: `seed:${g.key}`,
      }).returning().get().id;
      for (const t of g.types ?? []) tx.insert(tripGearTypes).values({ gearId: id, typeId: typeIds.get(t)! }).run();
      n++;
    }
    return n;
  });
}

// ---- Packlisten ----
export const listTrips = (familyId: number): Trip[] =>
  getDb().select().from(trips).where(eq(trips.familyId, familyId)).orderBy(asc(trips.fromDate), asc(trips.id)).all();
export const getTrip = (familyId: number, id: number): Trip | undefined =>
  getDb().select().from(trips).where(and(eq(trips.id, id), eq(trips.familyId, familyId))).get();
export const listBags = (familyId: number): TripBag[] =>
  getDb().select().from(tripBags).where(eq(tripBags.familyId, familyId)).orderBy(asc(tripBags.id)).all();
/** Einträge ohne die von Hand entfernten. */
export const itemsOf = (tripId: number): TripItem[] =>
  getDb().select().from(tripItems).where(and(eq(tripItems.tripId, tripId), eq(tripItems.dismissed, false))).orderBy(asc(tripItems.id)).all();

export type Travelers = { userIds: number[]; petIds: number[] };
export function travelersOf(tripIds: number[]): Map<number, Travelers> {
  const out = new Map<number, Travelers>(tripIds.map((i) => [i, { userIds: [], petIds: [] }]));
  if (tripIds.length)
    for (const r of getDb().select().from(tripTravelers).where(inArray(tripTravelers.tripId, tripIds)).orderBy(asc(tripTravelers.id)).all()) {
      if (r.userId) out.get(r.tripId)?.userIds.push(r.userId);
      if (r.petId) out.get(r.tripId)?.petIds.push(r.petId);
    }
  return out;
}

export function tripCounts(tripIds: number[]): Map<number, Count> {
  const out = new Map<number, Count>(tripIds.map((i) => [i, { done: 0, total: 0 }]));
  if (tripIds.length)
    for (const r of getDb().select({ t: tripItems.tripId, c: tripItems.checkedAt }).from(tripItems).where(and(inArray(tripItems.tripId, tripIds), eq(tripItems.dismissed, false))).all()) {
      const c = out.get(r.t)!;
      c.total++;
      if (r.c) c.done++;
    }
  return out;
}

export type TripDraft = { from: string; to: string; typeIds: number[]; userIds: number[]; petIds: number[] };
/** Reise mit Altersgruppen und Haustieren, so wie die Regeln sie brauchen. */
export function tripInput(familyId: number, people: User[], d: TripDraft): TripInput {
  const pets = listPets(familyId).map((p) => ({ id: p.id, name: p.name, species: p.species }));
  return {
    from: d.from, to: d.to, typeIds: d.typeIds,
    people: people.filter((p) => d.userIds.includes(p.id)).map((p) => ({ id: p.id, group: ageGroup(p, d.from) })),
    pets: pets.filter((p) => d.petIds.includes(p.id)), petsHome: pets.filter((p) => !d.petIds.includes(p.id)),
  };
}
export const draftOf = (t: Trip, who: Travelers): TripDraft => ({ from: t.fromDate, to: t.toDate, typeIds: parseIds(t.typeIds), ...who });

/** Was ändert sich an einer bestehenden Liste, wenn die Reise so aussieht? */
export function planTripUpdate(tripId: number, desired: GenItem[]): TripUpdate {
  const rows = getDb().select().from(tripItems).where(eq(tripItems.tripId, tripId)).all();
  return planUpdate(rows.map((r) => ({ ...r, checked: !!r.checkedAt })), desired);
}

/** Eigenes Gepäckstück der Person, falls es mitkommt. */
export const bagFor = (bags: TripBag[], bagIds: number[], userId: number | null) => (userId ? bags.find((b) => bagIds.includes(b.id) && b.userId === userId)?.id ?? null : null);

export function insertItems(tx: Tx, tripId: number, items: GenItem[], bags: TripBag[], bagIds: number[], origin: "template" | "weather" = "template") {
  for (const i of items) tx.insert(tripItems).values({ ...i, tripId, origin, bagId: i.phase === "before" ? null : bagFor(bags, bagIds, i.userId) }).run();
}

/** Neuer oder geänderter Vorlagen-Eintrag: in laufende Packlisten aufnehmen, wo Reiseart und Mitreisende passen. Gibt die Zahl der neuen Einträge zurück. */
export function addGearToTrips(tx: Tx, familyId: number, people: User[], gear: GearRule, today: string): number {
  const open = listTrips(familyId).filter((t) => !t.archivedAt && t.toDate >= today);
  const who = travelersOf(open.map((t) => t.id)), bags = listBags(familyId);
  let n = 0;
  for (const t of open) {
    const rows = tx.select().from(tripItems).where(eq(tripItems.tripId, t.id)).all();
    const add = generate([gear], tripInput(familyId, people, draftOf(t, who.get(t.id)!)))
      .filter((d) => !rows.some((r) => itemKey(r) === itemKey(d) || (r.gearId === d.gearId && r.userId === d.userId && r.petId === d.petId)));
    insertItems(tx, t.id, add, bags, parseIds(t.bagIds));
    n += add.length;
  }
  return n;
}

/** Person oder Tier gibt es nicht mehr: aus kommenden Reisen nehmen, offene Einträge entfallen. Vergangene Reisen bleiben, wie sie waren. */
export function dropTraveler(tx: Tx, familyId: number, who: { userId: number } | { petId: number }, today: string) {
  const ids = listTrips(familyId).filter((t) => t.toDate >= today && !t.archivedAt).map((t) => t.id);
  if (ids.length) {
    const [tc, ic] = "userId" in who ? [eq(tripTravelers.userId, who.userId), eq(tripItems.userId, who.userId)] : [eq(tripTravelers.petId, who.petId), eq(tripItems.petId, who.petId)];
    tx.delete(tripTravelers).where(and(inArray(tripTravelers.tripId, ids), tc)).run();
    tx.delete(tripItems).where(and(inArray(tripItems.tripId, ids), ic, isNull(tripItems.checkedAt))).run();
  }
  if ("userId" in who) tx.update(tripBags).set({ userId: null }).where(and(eq(tripBags.familyId, familyId), eq(tripBags.userId, who.userId))).run();
}

// ---- Verknüpfung mit Terminen ----
// Kennung eines Termins: "e12" (eigener) oder "g5~abc" (Google: Kalender und Google-Kennung, weil ext_events.id bei jedem Abgleich neu ist)
export const eventRef = (id: number) => `e${id}`;
export const googleRef = (sourceId: number, googleId: string) => `g${sourceId}~${googleId}`;
export const refOf = (t: Pick<Trip, "eventId" | "googleSourceId" | "googleEventId">): string | null =>
  t.eventId ? eventRef(t.eventId) : t.googleSourceId && t.googleEventId ? googleRef(t.googleSourceId, t.googleEventId) : null;

export type LinkedEvent = { from: string; to: string; title: string; emoji: string | null; location: string | null; personIds: string; petId: number | null; google: { sourceId: number; googleId: string; mode: "family" | "person"; ownerUserId: number | null } | null; eventId: number | null };
/** Sucht den Termin zur Kennung (nur eigene Familie, keine Serien). */
export function findEvent(familyId: number, ref: string): LinkedEvent | null {
  const db = getDb();
  if (ref[0] === "e") {
    const e = db.select().from(events).where(and(eq(events.id, Number(ref.slice(1)) || 0), eq(events.familyId, familyId))).get();
    return e && e.repeat === "none" ? { from: e.date, to: e.endDate ?? e.date, title: e.title, emoji: e.emoji, location: e.location, personIds: e.personIds, petId: e.petId, google: null, eventId: e.id } : null;
  }
  const cut = ref.indexOf("~"), sourceId = Number(ref.slice(1, cut)) || 0, googleId = ref.slice(cut + 1);
  if (ref[0] !== "g" || cut < 2 || !googleId) return null;
  // Termine über Mitternacht liegen in mehreren Zeilen vor
  const rows = db.select({ e: extEvents, s: calendarSources }).from(extEvents).innerJoin(calendarSources, eq(extEvents.sourceId, calendarSources.id)).innerJoin(googleAccounts, eq(calendarSources.accountId, googleAccounts.id))
    .where(and(eq(googleAccounts.familyId, familyId), eq(extEvents.sourceId, sourceId), eq(extEvents.googleId, googleId))).orderBy(asc(extEvents.date)).all();
  if (!rows.length) return null;
  const { e, s } = rows[0];
  return {
    from: e.date, to: rows.map((r) => r.e.endDate ?? r.e.date).sort().at(-1)!, title: e.rawTitle, emoji: null, location: e.location, personIds: "", petId: null, eventId: null,
    google: { sourceId, googleId, mode: s.mode, ownerUserId: s.ownerUserId },
  };
}

/** Ergänzt Termine um ihre Packliste und deren Fortschritt. */
export function attachTrips(familyId: number, items: CalItem[]): CalItem[] {
  const byRef = new Map(listTrips(familyId).map((t) => [refOf(t), t.id] as const).filter(([r]) => r));
  if (!byRef.size) return items;
  const ids = items.map((i) => (i.tripRef ? byRef.get(i.tripRef) : undefined)).filter((n) => n !== undefined);
  const counts = tripCounts([...new Set(ids)]);
  return items.map((i) => { const id = i.tripRef ? byRef.get(i.tripRef) : undefined; return id === undefined ? i : { ...i, trip: { id, ...counts.get(id)! } }; });
}

/** Nächste Reise für den Countdown in der Kopfzeile: ab 30 Tage vorher bis zum Abreisetag. */
export function nextTrip(familyId: number, today: string): { id: number; title: string; text: string } | null {
  const t = listTrips(familyId).find((x) => !x.archivedAt && x.fromDate >= today && x.fromDate <= addDays(today, COUNTDOWN_DAYS));
  return t ? { id: t.id, title: t.title, text: countdownText(t.fromDate, today)! } : null;
}

/** Reisen, die heute beginnen (für Morgenansicht und Wanddisplay). */
export const departingToday = (familyId: number, today: string): Trip[] => listTrips(familyId).filter((t) => t.fromDate === today && !t.archivedAt);

/** Kommende Reisen mit dem, was noch offen ist. */
export function tripsForReminder(familyId: number, today: string, dayOf: (ms: number) => string): TripForReminder[] {
  return listTrips(familyId).filter((t) => !t.archivedAt && t.fromDate > today && t.fromDate <= addDays(today, 7)).map((t) => {
    const open = itemsOf(t.id).filter((i) => !i.checkedAt), of = (p: string) => open.filter((i) => i.phase === p);
    return { id: t.id, title: t.title, emoji: t.emoji, from: t.fromDate, createdToday: dayOf(t.createdAt) === today, openBefore: of("before").map((i) => i.name), openPack: of("pack").length, openLast: of("last").length };
  });
}

/** Selbst Ergänztes einer früheren Reise für eine Kopie: nur Mitreisende, ohne „nicht gebraucht“ und ohne das, was die Vorlagen schon liefern. */
export function copiedItems(sourceId: number, d: TripDraft, desired: GenItem[]): TripItem[] {
  const have = new Set(desired.map(itemKey));
  return itemsOf(sourceId).filter((i) => i.origin === "manual" && !i.unused && (!i.userId || d.userIds.includes(i.userId)) && (!i.petId || d.petIds.includes(i.petId)) && !have.has(itemKey(i)));
}

/** Was fehlt bei diesem Wetter noch auf der Liste? Von Hand Entferntes wird nicht wieder vorgeschlagen. */
export function weatherItems(trip: Trip, people: User[], key: WeatherKey, gear = listGear(trip.familyId)): GenItem[] {
  const have = new Set(getDb().select().from(tripItems).where(eq(tripItems.tripId, trip.id)).all().map(itemKey));
  return generate(gear, tripInput(trip.familyId, people, draftOf(trip, travelersOf([trip.id]).get(trip.id)!)), key).filter((i) => !have.has(itemKey(i)));
}
