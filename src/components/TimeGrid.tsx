import { EventItem } from "./EventItem";
import { Overflow } from "./Overflow";
import { WeekScroll } from "./WeekScroll";
import { dayNum, dowLabel, toMin } from "@/lib/dates";
import { personsOf, type CalItem } from "@/lib/cal";
import { daySpan, layoutDay, occursOn, startLabel } from "@/lib/rules";
import type { Person } from "@/lib/types";

const FIRST = 360; // Raster beginnt um 6 Uhr
const TWO_LINES = 45; // kürzere Termine sind zu niedrig für Titel und Uhrzeit untereinander
const byHoliday = (a: CalItem, b: CalItem) => Number(!!b.holiday) - Number(!!a.holiday); // Feiertage zuerst

/** Stundenraster für einen oder mehrere Tage (Tagesansicht und Woche). */
export function TimeGrid({
  days, rows, people, canEdit, today, nowMin,
}: { days: string[]; rows: CalItem[]; people: Person[]; canEdit: boolean; today: string; nowMin: number }) {
  const single = days.length === 1;
  const maxLanes = single ? 4 : 2; // mehr Spuren nebeneinander werden zu "+N"
  const maxAllDay = single ? 4 : 2;
  const style = { gridTemplateColumns: `3rem repeat(${days.length}, minmax(0, 1fr))`, ...(single ? { minWidth: 0 } : {}) }; // die Mindestbreite aus dem CSS gilt nur für die Woche
  return (
    <WeekScroll focusMin={days.includes(today) ? nowMin : 480}>
      <div className="wk wkhead" style={style}>
        <div />
        {days.map((d) => (
          <div key={d} className={`dh${d === today ? " today" : ""}`}>
            {dowLabel(d)},<span className="dn">{dayNum(d)}</span>
          </div>
        ))}
        <div />
        {days.map((d) => (
          <AllDay key={d} d={d} rows={rows} people={people} canEdit={canEdit} today={today} max={maxAllDay} />
        ))}
      </div>
      <div className="wk" style={style}>
        <div className="hours">
          {Array.from({ length: 18 }, (_, i) => (
            <div key={i} className="hcell"><span>{i + 6}</span></div>
          ))}
        </div>
        {days.map((d) => {
          const items = rows
            .filter((e) => !e.allDay && e.startTime && e.endTime && occursOn(e, d))
            .map((ev) => {
              const { from, to } = daySpan(ev, d), s = Math.max(FIRST, toMin(from));
              return { ev, s, e: Math.min(1440, Math.max(toMin(to), s + 30)) };
            });
          const placed = layoutDay(items);
          const clusters = [...new Set(placed.map((x) => x.cluster))]
            .map((no) => {
              const inC = placed.filter((x) => x.cluster === no);
              return { no, s: Math.min(...inC.map((x) => x.s)), hidden: inC.filter((x) => x.lane >= maxLanes).map((x) => x.ev) };
            })
            .filter((c) => c.hidden.length > 0);
          return (
            <div key={d} className="daycol">
              {d === today && nowMin >= FIRST && <div className="nowline" style={{ top: `calc(${(nowMin - FIRST) / 60} * var(--hh))` }} />}
              {placed.filter((x) => x.lane < maxLanes).map((x) => {
                const lanes = Math.min(x.lanes, maxLanes);
                return (
                  <EventItem
                    key={x.ev.key} item={x.ev} day={d} persons={personsOf(x.ev, people)} people={people} canEdit={canEdit} today={today}
                    variant="block" short={x.e - x.s < TWO_LINES ? startLabel(x.ev, d) : undefined} time={`${x.ev.startTime} – ${x.ev.endTime}${single && x.ev.location ? ` · ${x.ev.location}` : ""}`}
                    style={{
                      top: `calc(${(x.s - FIRST) / 60} * var(--hh))`,
                      height: `calc(${(x.e - x.s) / 60} * var(--hh))`,
                      left: `${(x.lane / lanes) * 100}%`,
                      width: `${100 / lanes}%`,
                    }}
                  />
                );
              })}
              {clusters.map((c) => (
                <Overflow
                  key={c.no} day={d} items={c.hidden} people={people} canEdit={canEdit} today={today} title={`Weitere Termine, ${dowLabel(d)} ${dayNum(d)}.`}
                  style={{ top: `calc(${(c.s - FIRST) / 60} * var(--hh))` }}
                />
              ))}
            </div>
          );
        })}
      </div>
    </WeekScroll>
  );
}

function AllDay({ d, rows, people, canEdit, today, max }: { d: string; rows: CalItem[]; people: Person[]; canEdit: boolean; today: string; max: number }) {
  const all = rows.filter((e) => e.allDay && occursOn(e, d)).sort(byHoliday);
  const shown = all.slice(0, max), rest = all.slice(max);
  return (
    <div className="allday">
      {shown.map((e) => (
        <EventItem key={e.key} item={e} day={d} persons={personsOf(e, people)} people={people} canEdit={canEdit} today={today} variant="chip" />
      ))}
      {rest.length > 0 && <Overflow day={d} items={rest} people={people} canEdit={canEdit} today={today} title={`Ganztägig, ${dowLabel(d)} ${dayNum(d)}.`} className="plusn inline" />}
    </div>
  );
}
