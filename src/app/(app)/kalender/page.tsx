import Link from "next/link";
import { EventSearch } from "@/components/EventSearch";
import { MonthGrid } from "@/components/MonthGrid";
import { TimeGrid } from "@/components/TimeGrid";
import { requireCtx } from "@/lib/auth";
import { holidayItems, loadCalItems } from "@/lib/calendar-items";
import { addDays, addMonths, dowLabel, fmtDM, isDate, isoWeek, monthGrid, monthLabel, nowIn, toMin, weekDays, weekStart } from "@/lib/dates";
import { getViewSettings } from "@/lib/view-settings";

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

  const set = getViewSettings();
  const rolling = set.weekMode === "rolling";
  const days =
    view === "day" ? [anchor]
    : view === "week" ? weekDays(anchor, rolling, set.weekBack)
    : monthGrid(anchor).flat();
  const from = days[0], to = days[days.length - 1];

  const people = ctx.people.map((p) => ({ id: p.id, name: p.name, colorKey: p.colorKey, emoji: p.emoji, photoName: p.photoName }));
  const items = [...loadCalItems(ctx, from, to), ...(set.showHolidays ? holidayItems(from, to, set.state) : [])];
  const rows = items.filter((e) => ctx.filterId === null || e.personIds.length === 0 || e.personIds.includes(ctx.filterId));

  const href = (v: View, d: string) => `?v=${v}&d=${d}`;
  const step = (n: number) => (view === "day" ? addDays(anchor, n) : view === "week" ? addDays(anchor, 7 * n) : addMonths(anchor, n));
  const first = (d: string) => (rolling ? addDays(d, -set.weekBack) : weekStart(d));
  const range = (d: string) => `${fmtDM(first(d))} – ${fmtDM(addDays(first(d), 6))}`;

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
        {view === "week" && !rolling && <span className="kw">KW {isoWeek(weekStart(anchor))}</span>}
        <EventSearch />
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
