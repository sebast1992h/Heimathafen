import Link from "next/link";
import { and, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { calendarSources, events, extEvents, googleAccounts, type EventRow } from "@/db/schema";
import { MonthGrid } from "@/components/MonthGrid";
import { TimeGrid } from "@/components/TimeGrid";
import { requireCtx } from "@/lib/auth";
import type { CalItem } from "@/lib/cal";
import { addDays, addMonths, dowLabel, fmtDM, isDate, isoWeek, monthGrid, monthLabel, nowIn, toMin, weekStart } from "@/lib/dates";
import { sourceWritable } from "@/lib/google";
import { parseTitle } from "@/lib/prefix";

type View = "day" | "week" | "month";
const VIEWS: [View, string][] = [["day", "Tag"], ["week", "Woche"], ["month", "Monat"]];

export default async function KalenderPage({ searchParams }: { searchParams: Promise<{ v?: string; d?: string; w?: string }> }) {
  const ctx = await requireCtx();
  const q = await searchParams;
  const now = nowIn(ctx.tz);
  const today = now.date;
  const view: View = q.v === "day" || q.v === "month" ? q.v : "week";
  let anchor = isDate(q.d) ? addDays(q.d, 0) : addDays(today, (Math.trunc(Number(q.w)) || 0) * 7); // ?w=… stammt aus der ersten Version
  if (anchor < "2000-01-01" || anchor > "2100-12-31") anchor = today;

  const days =
    view === "day" ? [anchor]
    : view === "week" ? Array.from({ length: 7 }, (_, i) => addDays(weekStart(anchor), i))
    : monthGrid(anchor).flat();
  const from = days[0], to = days[days.length - 1];

  const db = getDb();
  const people = ctx.people.map((p) => ({ id: p.id, name: p.name, colorKey: p.colorKey, emoji: p.emoji, photoName: p.photoName }));
  const named = ctx.people.map((p) => ({ id: p.id, name: p.name, aliases: p.aliases }));
  const local: CalItem[] = db.select().from(events)
    .where(and(eq(events.familyId, ctx.family.id), lte(events.date, to))).all()
    .map((e) => ({ ...e, key: `l${e.id}`, readOnly: false, rawTitle: null, personIds: e.personIds ? e.personIds.split(",").map(Number) : [], source: null, row: e }));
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
  const google: CalItem[] = gRows
    .map(({ e, s, a }) => {
      const parsed = s.mode === "family" ? parseTitle(e.rawTitle, named) : { title: e.rawTitle, personIds: s.ownerUserId ? [s.ownerUserId] : [] };
      const editable = ctx.canEdit && sourceWritable(s, a) && (parts.get(`${s.id}|${e.googleId}`) ?? 1) === 1;
      const row = editable ? ({
        id: e.id, familyId: ctx.family.id, title: parsed.title, emoji: null, personId: parsed.personIds[0] ?? null, personIds: parsed.personIds.join(","),
        date: e.date, endDate: e.endDate, startTime: e.startTime, endTime: e.endTime, allDay: e.allDay, repeat: "none", location: e.location, createdBy: null,
      } as EventRow) : undefined;
      return { id: e.id, key: `g${e.id}`, readOnly: !editable, row, gcal: editable ? { sourceId: s.id, extId: e.id } : undefined, title: parsed.title, rawTitle: e.rawTitle, emoji: null, personIds: parsed.personIds,
        date: e.date, endDate: e.endDate, startTime: e.startTime, endTime: e.endTime, allDay: e.allDay, repeat: "none", location: e.location, source: s.name };
    });
  const rows = [...local, ...google].filter((e) => ctx.filterId === null || e.personIds.length === 0 || e.personIds.includes(ctx.filterId));

  const href = (v: View, d: string) => `?v=${v}&d=${d}`;
  const step = (n: number) => (view === "day" ? addDays(anchor, n) : view === "week" ? addDays(anchor, 7 * n) : addMonths(anchor, n));
  const range = (d: string) => `${fmtDM(weekStart(d))} – ${fmtDM(addDays(weekStart(d), 6))}`;

  return (
    <>
      <div className="toolbar">
        <Link className="pill round" href={href(view, step(-1))} aria-label="Zurück">‹</Link>
        {view === "day" && <span className="pill on">{dowLabel(anchor)}, {fmtDM(anchor)}{anchor === today ? " (heute)" : ""}</span>}
        {view === "week" && (
          <>
            <span className="pill on">{range(anchor)}</span>
            <Link className="pill" href={href("week", addDays(anchor, 7))}>{range(addDays(anchor, 7))}</Link>
          </>
        )}
        {view === "month" && <span className="pill on">{monthLabel(anchor)}</span>}
        <Link className="pill round" href={href(view, step(1))} aria-label="Weiter">›</Link>
        {!days.includes(today) && <Link className="pill round" href={href(view, today)}>Heute</Link>}
        {view === "week" && <span className="kw">KW {isoWeek(weekStart(anchor))}</span>}
        <div className="grow" />
        <div className="viewswitch" role="tablist" aria-label="Ansicht">
          {VIEWS.map(([v, label]) => (
            <Link key={v} role="tab" aria-selected={view === v} className={`pill${view === v ? " on" : ""}`} href={href(v, anchor)}>{label}</Link>
          ))}
        </div>
      </div>
      {view === "month" ? (
        <MonthGrid anchor={anchor} rows={rows} people={people} canEdit={ctx.canEdit} today={today} />
      ) : (
        <TimeGrid days={days} rows={rows} people={people} canEdit={ctx.canEdit} today={today} nowMin={toMin(now.time)} />
      )}
    </>
  );
}
