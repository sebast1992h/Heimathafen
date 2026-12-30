import Link from "next/link";
import { EventItem } from "./EventItem";
import { DAY_SHORT, MONTH_SHORT, dayNum, monthGrid } from "@/lib/dates";
import { personsOf, type CalItem } from "@/lib/cal";
import { occursOn, startLabel } from "@/lib/rules";
import type { Person } from "@/lib/types";

const MAX = 3;

export function MonthGrid({
  anchor, rows, people, canEdit, today,
}: { anchor: string; rows: CalItem[]; people: Person[]; canEdit: boolean; today: string }) {
  const weeks = monthGrid(anchor);
  const month = anchor.slice(0, 7);
  const dayHref = (d: string) => `?v=day&d=${d}`;
  return (
    <div className="month" style={{ gridTemplateRows: `auto repeat(${weeks.length}, minmax(0, 1fr))` }}>
      {DAY_SHORT.map((d) => <div className="mh" key={d}>{d}</div>)}
      {weeks.flat().map((d) => {
        const list = rows
          .filter((e) => occursOn(e, d))
          .sort((a, b) => Number(!!b.holiday) - Number(!!a.holiday) || Number(b.allDay) - Number(a.allDay) || (a.startTime ?? "").localeCompare(b.startTime ?? ""));
        const shown = list.slice(0, MAX);
        const more = list.length - shown.length;
        return (
          <div key={d} className={`mcell${d.slice(0, 7) !== month ? " out" : ""}${d === today ? " today" : ""}`}>
            <Link href={dayHref(d)} className="mnum" aria-label={`Tag ${d} öffnen`}>
              {dayNum(d)}{dayNum(d) === 1 ? `. ${MONTH_SHORT[Number(d.slice(5, 7)) - 1]}` : ""}
            </Link>
            {shown.map((e) => (
              <EventItem
                key={e.key} item={e} day={d} persons={personsOf(e, people)} people={people} canEdit={canEdit} today={today}
                variant="mini" time={e.allDay || !e.startTime ? undefined : startLabel(e, d)}
              />
            ))}
            {more > 0 && <Link href={dayHref(d)} className="more">+{more}</Link>}
          </div>
        );
      })}
    </div>
  );
}
