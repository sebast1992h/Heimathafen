"use client";
import { overNight } from "@/lib/rules";
import Link from "next/link";
import { useState, type CSSProperties } from "react";
import { ModalShell } from "./Modal";
import { EventForm } from "./Forms";
import { colorVars, markVars } from "@/lib/colors";
import { fmtDM } from "@/lib/dates";
import type { CalItem } from "@/lib/cal";
import type { Person } from "@/lib/types";

const REPEAT: Record<string, string> = { daily: "täglich", weekly: "wöchentlich", monthly: "monatlich", yearly: "jährlich" };

export function EventItem({
  item, day, persons, people, canEdit, today, variant, style, time, short,
}: {
  item: CalItem; day: string; persons: Person[]; people: Person[]; canEdit: boolean; today: string;
  variant: "block" | "chip" | "mini"; style?: CSSProperties; time?: string;
  short?: string; // Beginn eines kurzen Termins: alles in einer Zeile, weil nur eine hineinpasst
}) {
  const [open, setOpen] = useState(false);
  const when = item.allDay
    ? item.repeat !== "none" ? `${fmtDM(day)} ganztägig` : item.endDate ? `${fmtDM(item.date)} bis ${fmtDM(item.endDate)}` : `${fmtDM(item.date)} ganztägig`
    : overNight(item) ? `${fmtDM(item.date)}, ${item.startTime} Uhr bis ${fmtDM(item.endDate!)}, ${item.endTime} Uhr`
    : `${fmtDM(item.repeat !== "none" ? day : item.date)}, ${item.startTime}–${item.endTime} Uhr`;
  const badge = persons.map((p) => p.name.slice(0, 1).toUpperCase()).join("");
  const label = `${item.title}${item.emoji ? ` ${item.emoji}` : ""}`;
  return (
    <>
      <button type="button" className={`ev ${variant}${short ? " short" : ""}${item.holiday ? " holiday" : ""}${item.mark ? " marked" : ""}${item.hidden ? " hiddenev" : ""}`} style={{ ...colorVars(persons[0]?.colorKey ?? item.colorKey), ...markVars(item.mark), ...style }} onClick={() => setOpen(true)}>
        {short && <small>{short}</small>}
        <b>{label}</b>
        {!short && time && <small>{time}</small>}
        {!short && item.trip && <small className="evtrip">🧳 {item.trip.done}/{item.trip.total}</small>}
        {badge && <i className="badge">{badge}</i>}
      </button>
      {open && (
        <ModalShell title={label} onClose={() => setOpen(false)}>
          {item.trip ? (
            <Link className="triplink" href={`/listen/packen/${item.trip.id}`}><span className="big">🧳</span><span><b>Packliste öffnen</b><small>{item.trip.done} von {item.trip.total} erledigt</small></span><span aria-hidden>›</span></Link>
          ) : canEdit && item.tripRef && (item.endDate ?? item.date) >= today && (
            <Link className="triplink new" href={`/listen/packen?neu=${encodeURIComponent(item.tripRef)}`}><span className="big">🧳</span><span><b>Packliste anlegen</b><small>Zeitraum, Ort und Personen werden übernommen</small></span><span aria-hidden>›</span></Link>
          )}
          {canEdit && !item.holiday && !item.petBirthday && <p><Link className="btn small" href={`/verwaltung?tab=regeln&neu=${encodeURIComponent(item.title)}`}>🔤 Regel für solche Termine</Link></p>}
          {item.holiday ? (
            <div className="details">
              <p>{item.endDate ? `${fmtDM(item.date)} bis ${fmtDM(item.endDate)}` : fmtDM(item.date)} · {item.source}</p>
            </div>
          ) : item.petBirthday ? (
            <div className="details"><p>{item.date.slice(8)}.{item.date.slice(5, 7)}.{item.date.slice(0, 4)} · jährlich</p><p className="hint">Wird im Tierprofil geändert (Tiere → {item.petName}).</p></div>
          ) : canEdit && item.row ? (
            <EventForm people={people} ev={item.row} day={day} today={today} google={item.gcal} />
          ) : (
            <div className="details">
              <p>{when}</p>
              <p>{persons.length ? persons.map((p) => p.name).join(", ") : item.petName ? "" : "Ganze Familie"}{item.petName ? `${persons.length ? " mit " : ""}🐾 ${item.petName}` : ""}</p>
              {item.repeat !== "none" && <p>Wiederholt sich: {REPEAT[item.repeat]}</p>}
              {item.location && <p>📍 {item.location}</p>}
              {(item.row?.noSchool || item.offFor) && <p>🏖️ Kein Unterricht, Kita zu</p>}
              {item.source && (
                <p className="hint">
                  Aus dem Google-Kalender „{item.source}“{item.rawTitle && item.rawTitle !== item.title ? `, Original: ${item.rawTitle}` : ""}. Änderungen bitte in Google vornehmen.
                </p>
              )}
              {!item.source && !canEdit && <p className="hint">Zum Bearbeiten oben auf das Schloss 🔒 tippen.</p>}
            </div>
          )}
        </ModalShell>
      )}
    </>
  );
}
