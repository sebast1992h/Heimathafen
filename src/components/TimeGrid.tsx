import { EventItem } from "./EventItem";
import { WeekScroll } from "./WeekScroll";
import { dayNum, dowLabel, toMin } from "@/lib/dates";
import { personsOf, type CalItem } from "@/lib/cal";
import { layoutDay, occursOn } from "@/lib/rules";
import type { Person } from "@/lib/types";

const FIRST = 360; // Raster beginnt um 6 Uhr

/** Stundenraster für einen oder mehrere Tage (Tagesansicht und Woche). */
export function TimeGrid({
  days, rows, people, canEdit, today, nowMin,
}: { days: string[]; rows: CalItem[]; people: Person[]; canEdit: boolean; today: string; nowMin: number }) {
  const single = days.length === 1;
  const style = { gridTemplateColumns: `3rem repeat(${days.length}, minmax(0, 1fr))`, minWidth: single ? undefined : "46rem" };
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
          <div key={d} className="allday">
            {rows.filter((e) => e.allDay && occursOn(e, d)).map((e) => (
              <EventItem key={e.key} item={e} persons={personsOf(e, people)} people={people} canEdit={canEdit} today={today} variant="chip" />
            ))}
          </div>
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
              const s = Math.max(FIRST, toMin(ev.startTime!));
              return { ev, s, e: Math.min(1440, Math.max(toMin(ev.endTime!), s + 30)) };
            });
          return (
            <div key={d} className="daycol">
              {d === today && nowMin >= FIRST && <div className="nowline" style={{ top: `calc(${(nowMin - FIRST) / 60} * var(--hh))` }} />}
              {layoutDay(items).map((x) => (
                <EventItem
                  key={x.ev.key} item={x.ev} persons={personsOf(x.ev, people)} people={people} canEdit={canEdit} today={today}
                  variant="block" time={`${x.ev.startTime} – ${x.ev.endTime}${single && x.ev.location ? ` · ${x.ev.location}` : ""}`}
                  style={{
                    top: `calc(${(x.s - FIRST) / 60} * var(--hh))`,
                    height: `calc(${(x.e - x.s) / 60} * var(--hh))`,
                    left: `${(x.lane / x.lanes) * 100}%`,
                    width: `${100 / x.lanes}%`,
                  }}
                />
              ))}
            </div>
          );
        })}
      </div>
    </WeekScroll>
  );
}
