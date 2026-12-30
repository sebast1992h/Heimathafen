import Link from "next/link";
import { EventSearch } from "@/components/EventSearch";
import { MonthGrid } from "@/components/MonthGrid";
import { TimeGrid } from "@/components/TimeGrid";
import { StartCard } from "@/components/StartCard";
import { startSteps } from "@/lib/start";
import { requireCtx } from "@/lib/auth";
import { allHolidayItems, loadCalItems } from "@/lib/calendar-items";
import { addDays, addMonths, dowLabel, fmtDM, isDate, isoWeek, monthGrid, monthLabel, nowIn, toMin, weekDays, weekStart } from "@/lib/dates";
import { More, ViewSelect } from "@/components/Compact";
import { occursOn } from "@/lib/rules";
import { getViewSettings } from "@/lib/view-settings";

type View = "day" | "week" | "month";
const VIEWS: [View, string][] = [["day", "Tag"], ["week", "Woche"], ["month", "Monat"]];

export default async function KalenderPage({ searchParams }: { searchParams: Promise<{ v?: string; d?: string; w?: string; a?: string }> }) {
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
  const items = [...loadCalItems(ctx, from, to), ...allHolidayItems(from, to, set)];
  const mine = items.filter((e) => ctx.filterId === null || e.personIds.length === 0 || e.personIds.includes(ctx.filterId));
  const showHidden = q.a === "1"; // von Terminregeln ausgeblendete Termine blass dazunehmen
  const hiddenCount = mine.filter((e) => e.hidden && days.some((d) => occursOn(e, d))).length;
  const rows = showHidden ? mine : mine.filter((e) => !e.hidden);

  const href = (v: View, d: string, a = showHidden) => `?v=${v}&d=${d}${a ? "&a=1" : ""}`;
  const step = (n: number) => (view === "day" ? addDays(anchor, n) : view === "week" ? addDays(anchor, 7 * n) : addMonths(anchor, n));
  const first = (d: string) => (rolling ? addDays(d, -set.weekBack) : weekStart(d));
  const range = (d: string) => `${fmtDM(first(d))} – ${fmtDM(addDays(first(d), 6))}`;

  const steps = ctx.canEdit && !ctx.isDisplay && ctx.user.role !== "child" ? startSteps(ctx.family.id, ctx.people.length) : null;
  return (
    <>
      {steps && <StartCard steps={steps} />}
      <div className="toolbar">
        <Link className="pill round" href={href(view, step(-1))} aria-label="Zurück">‹</Link>
        {view === "day" && <span className="pill on">{dowLabel(anchor)}, {fmtDM(anchor)}{anchor === today && <span className="isnow">&nbsp;(heute)</span>}</span>}
        {view === "week" && (
          <>
            <span className="pill on">{range(anchor)}</span>
            <Link className="pill nextweek" href={href("week", addDays(anchor, 7))}>{range(addDays(anchor, 7))}</Link>
          </>
        )}
        {view === "month" && <span className="pill on">{monthLabel(anchor)}</span>}
        <Link className="pill round" href={href(view, step(1))} aria-label="Weiter">›</Link>
        {!days.includes(today) && <Link className="pill round today-btn" href={href(view, today)} aria-label="Heute"><span>Heute</span></Link>}
        {view === "week" && !rolling && <span className="kw">KW {isoWeek(weekStart(anchor))}</span>}
        <div className="grow" />
        <ViewSelect label="Ansicht" value={view} options={VIEWS.map(([v, label]) => [v, label, href(v, anchor)])} />
        <More>
          <EventSearch />
          {(showHidden || hiddenCount > 0) && <Link className={`pill${showHidden ? " on" : ""}`} href={href(view, anchor, !showHidden)} aria-pressed={showHidden}>{showHidden ? "Ausgeblendete verbergen" : `Ausgeblendete anzeigen (${hiddenCount})`}</Link>}
        </More>
        <div className="viewswitch swapped" role="tablist" aria-label="Ansicht">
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
