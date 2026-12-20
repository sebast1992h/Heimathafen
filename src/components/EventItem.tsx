"use client";
import { useState, type CSSProperties } from "react";
import { ModalShell } from "./Modal";
import { EventForm } from "./Forms";
import { colorVars } from "@/lib/colors";
import { fmtDM } from "@/lib/dates";
import type { CalItem } from "@/lib/cal";
import type { Person } from "@/lib/types";

const REPEAT: Record<string, string> = { daily: "täglich", weekly: "wöchentlich", monthly: "monatlich", yearly: "jährlich" };

export function EventItem({
  item, persons, people, canEdit, today, variant, style, time,
}: {
  item: CalItem; persons: Person[]; people: Person[]; canEdit: boolean; today: string;
  variant: "block" | "chip" | "mini"; style?: CSSProperties; time?: string;
}) {
  const [open, setOpen] = useState(false);
  const when = item.allDay
    ? item.endDate ? `${fmtDM(item.date)} bis ${fmtDM(item.endDate)}` : `${fmtDM(item.date)} ganztägig`
    : `${fmtDM(item.date)}, ${item.startTime}–${item.endTime} Uhr`;
  const badge = persons.map((p) => p.name.slice(0, 1).toUpperCase()).join("");
  const label = `${item.title}${item.emoji ? ` ${item.emoji}` : ""}`;
  return (
    <>
      <button type="button" className={`ev ${variant}${item.holiday ? " holiday" : ""}`} style={{ ...colorVars(persons[0]?.colorKey), ...style }} onClick={() => setOpen(true)}>
        <b>{label}</b>
        {time && <small>{time}</small>}
        {badge && <i className="badge">{badge}</i>}
      </button>
      {open && (
        <ModalShell title={label} onClose={() => setOpen(false)}>
          {item.holiday ? (
            <div className="details">
              <p>{item.endDate ? `${fmtDM(item.date)} bis ${fmtDM(item.endDate)}` : fmtDM(item.date)} · {item.source}</p>
            </div>
          ) : canEdit && item.row ? (
            <EventForm people={people} ev={item.row} today={today} google={item.gcal} />
          ) : (
            <div className="details">
              <p>{when}</p>
              <p>{persons.length ? persons.map((p) => p.name).join(", ") : "Ganze Familie"}</p>
              {item.repeat !== "none" && <p>Wiederholt sich: {REPEAT[item.repeat]}</p>}
              {item.location && <p>📍 {item.location}</p>}
              {item.row?.noSchool && <p>🏖️ Kein Unterricht, Kita zu</p>}
              {item.source && (
                <p className="hint">
                  Aus dem Google-Kalender „{item.source}“{item.rawTitle && item.rawTitle !== item.title ? `, Original: ${item.rawTitle}` : ""}. Änderungen bitte in Google vornehmen.
                </p>
              )}
              {!item.source && !canEdit && <p className="hint">Zum Bearbeiten bitte oben rechts entsperren.</p>}
            </div>
          )}
        </ModalShell>
      )}
    </>
  );
}
