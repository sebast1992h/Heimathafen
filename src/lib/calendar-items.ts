import { and, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { calendarSources, events, extEvents, googleAccounts, type EventRow } from "@/db/schema";
import type { requireCtx } from "@/lib/auth";
import type { CalItem } from "@/lib/cal";
import { sourceWritable } from "@/lib/google";
import { holidaysBetween, STATES } from "@/lib/holidays";
import { parseTitle } from "@/lib/prefix";
import { schoolHolidayItems } from "@/lib/school-holidays";
import type { ViewSettings } from "@/lib/view-settings";
import { listPets } from "@/lib/pets";
import { applyRules } from "@/lib/rule-core";
import { listRules } from "@/lib/event-rules";
import { attachTrips, eventRef, googleRef } from "@/lib/trips";

type Full = Awaited<ReturnType<typeof requireCtx>>;
/** Das, was zum Laden gebraucht wird (der Erinnerungsdienst hat keine Sitzung). */
type Ctx = { people: Full["people"]; family: { id: number }; canEdit: boolean };

/** Alle Termine (selbst angelegte und aus Google) im Zeitraum, mit Namenserkennung und Bearbeitungsrechten. */
export function loadCalItems(ctx: Ctx, from: string, to: string): CalItem[] {
  const db = getDb();
  const named = ctx.people.map((p) => ({ id: p.id, name: p.name, aliases: p.aliases }));
  const pets = listPets(ctx.family.id);
  const petOf = (id: number | null) => (id ? pets.find((p) => p.id === id) : undefined);
  const local: CalItem[] = db.select().from(events)
    .where(and(eq(events.familyId, ctx.family.id), lte(events.date, to))).all()
    .map((e) => ({ ...e, key: `l${e.id}`, readOnly: false, rawTitle: null, personIds: e.personIds ? e.personIds.split(",").map(Number) : [], source: null, row: e, petName: petOf(e.petId)?.name, colorKey: petOf(e.petId)?.colorKey, tripRef: e.repeat === "none" ? eventRef(e.id) : undefined }));
  // Geburtstage und „Zuhause seit“ der Tiere (jährlich, nur Anzeige)
  const petDays: CalItem[] = pets.flatMap((p, i) => ([
    p.birthday && { d: p.birthday, t: `${p.emoji ?? "🐾"} Geburtstag: ${p.name}`, k: "b" },
    p.homeSince && { d: p.homeSince, t: `🏠 ${p.name} ist eingezogen (Jahrestag)`, k: "h" },
  ].filter(Boolean) as { d: string; t: string; k: string }[]).map((x, j) => ({
    key: `p${p.id}${x.k}`, id: -1000 - i * 2 - j, readOnly: true, title: x.t, rawTitle: null, emoji: null, personIds: [], date: x.d, endDate: null, startTime: null, endTime: null,
    allDay: true, repeat: "yearly", location: null, source: null, petId: p.id, petName: p.name, petBirthday: true, colorKey: p.colorKey,
  } as CalItem)));
  const gRows = db.select({ e: extEvents, s: calendarSources, a: googleAccounts }).from(extEvents)
    .innerJoin(calendarSources, eq(extEvents.sourceId, calendarSources.id))
    .innerJoin(googleAccounts, eq(calendarSources.accountId, googleAccounts.id))
    .where(and(eq(googleAccounts.familyId, ctx.family.id), eq(calendarSources.enabled, true), lte(extEvents.date, to),
      gte(sql`coalesce(${extEvents.endDate}, ${extEvents.date})`, from))).all();
  // Termine über Mitternacht sind in mehrere Abschnitte geteilt und lassen sich hier nicht bearbeiten
  const parts = new Map<string, number>();
  if (ctx.canEdit && gRows.length) {
    const counted = db.select({ sid: extEvents.sourceId, gid: extEvents.googleId, n: sql<number>`count(*)` }).from(extEvents)
      .where(inArray(extEvents.googleId, [...new Set(gRows.map((r) => r.e.googleId))])).groupBy(extEvents.sourceId, extEvents.googleId).all();
    for (const c of counted) parts.set(`${c.sid}|${c.gid}`, Number(c.n));
  }
  const google: CalItem[] = gRows.map(({ e, s, a }) => {
    const parsed = s.mode === "family" ? parseTitle(e.rawTitle, named) : { title: e.rawTitle, personIds: s.ownerUserId ? [s.ownerUserId] : [] };
    const editable = ctx.canEdit && sourceWritable(s, a) && (parts.get(`${s.id}|${e.googleId}`) ?? 1) === 1;
    const row = editable ? ({
      id: e.id, familyId: ctx.family.id, title: parsed.title, emoji: null, personId: parsed.personIds[0] ?? null, personIds: parsed.personIds.join(","),
      date: e.date, endDate: e.endDate, startTime: e.startTime, endTime: e.endTime, allDay: e.allDay, repeat: "none", location: e.location, createdBy: null, remindMin: null, noSchool: false, skipDates: "",
    } as EventRow) : undefined;
    return {
      id: e.id, key: `g${e.id}`, readOnly: !editable, row, gcal: editable ? { sourceId: s.id, extId: e.id } : undefined, title: parsed.title, rawTitle: e.rawTitle, emoji: null,
      personIds: parsed.personIds, date: e.date, endDate: e.endDate, startTime: e.startTime, endTime: e.endTime, allDay: e.allDay, repeat: "none", location: e.location, source: s.name,
      tripRef: s.kind === "birthday" || e.eventType === "birthday" ? undefined : googleRef(s.id, e.googleId),
    };
  });
  return applyRules(attachTrips(ctx.family.id, [...local, ...petDays, ...google]), listRules(ctx.family.id));
}

/** Feiertage als ganztägige, schreibgeschützte Einträge. */
export function holidayItems(from: string, to: string, state: string): CalItem[] {
  return holidaysBetween(from, to, state).map((h, i) => ({
    key: `h${h.date}${i}`, id: -1 - i, readOnly: true, title: h.name, rawTitle: null, emoji: null, personIds: [], date: h.date, endDate: null,
    startTime: null, endTime: null, allDay: true, repeat: "none", location: null, source: `Feiertag in ${STATES[state] ?? state}`, holiday: true,
  }));
}

/** Feiertage und Schulferien, je nach Einstellung. */
export function allHolidayItems(from: string, to: string, vs: ViewSettings): CalItem[] {
  return [...(vs.showHolidays ? holidayItems(from, to, vs.state) : []), ...(vs.showSchoolHolidays ? schoolHolidayItems(from, to, vs.state) : [])];
}
