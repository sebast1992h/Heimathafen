"use client";
import { useMemo, useState } from "react";
import { Avatar } from "./Avatar";
import { ChoreCard } from "./ChoreCard";
import { colorVars } from "@/lib/colors";

type Seg = "morning" | "day" | "evening";
export type MobileItem = { id: number; title: string; emoji: string | null; timeOfDay: Seg; sub: string; state: "open" | "pending" | "done"; own: boolean };
type Person = { id: number; name: string; colorKey: string; emoji: string | null; photoName?: string | null };

const SEGS: [Seg, string, string][] = [["morning", "Morgens", "☀️"], ["day", "Tagsüber", "📋"], ["evening", "Abends", "🌙"]];

/** Aufgaben einer Person für das Handy: Fortschritt, Umschalter nach Tageszeit, große Karten. */
export function MobileChores({
  person, balance, items, date, disabled, hour,
}: { person: Person; balance: number; items: MobileItem[]; date: string; disabled: boolean; hour: number }) {
  const own = items.filter((i) => i.own);
  const done = own.filter((i) => i.state !== "open").length;
  const initial = useMemo<Seg>(() => {
    const now: Seg = hour < 11 ? "morning" : hour < 17 ? "day" : "evening";
    const has = (s: Seg) => items.some((i) => i.timeOfDay === s);
    return has(now) ? now : SEGS.map((s) => s[0]).find(has) ?? now;
    // nur beim ersten Anzeigen wählen, später bleibt die Auswahl der Person
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [seg, setSeg] = useState<Seg>(initial);
  const [hideDone, setHideDone] = useState(false);
  const inSeg = items.filter((i) => i.timeOfDay === seg);
  const shown = inSeg.filter((i) => !hideDone || i.state === "open");
  const segName = SEGS.find((s) => s[0] === seg)![1];

  return (
    <div className="mchores" style={colorVars(person.colorKey)}>
      <div className="mhead">
        <Avatar p={person} size="lg" />
        <div className="mwho">
          <div className="mrow">
            <b className="nm">{person.name}</b>
            <span className="coins"><i className="coin" />{balance}</span>
          </div>
          {own.length > 0 ? (
            <div className="mrow">
              <span className="mprog" role="progressbar" aria-valuemin={0} aria-valuemax={own.length} aria-valuenow={done}><i style={{ width: `${(done / own.length) * 100}%` }} /></span>
              <span className="mcount">{done}/{own.length}</span>
            </div>
          ) : (
            <small className="hint">Keine eigenen Aufgaben</small>
          )}
        </div>
        <button type="button" className="iconbtn eye" aria-pressed={hideDone} aria-label={hideDone ? "Erledigte wieder zeigen" : "Erledigte ausblenden"} onClick={() => setHideDone((v) => !v)}>
          <svg viewBox="0 0 24 24" aria-hidden><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />{hideDone && <path d="M4 4l16 16" />}</svg>
        </button>
      </div>

      <div className="seg" role="tablist" aria-label="Tageszeit">
        {SEGS.map(([k, label, emoji]) => {
          const open = items.filter((i) => i.timeOfDay === k && i.state === "open").length;
          return (
            <button key={k} type="button" role="tab" aria-selected={seg === k} className={seg === k ? "on" : ""} onClick={() => setSeg(k)}>
              <span aria-hidden>{emoji}</span> {label}{open > 0 && <span className="cnt">{open}</span>}
            </button>
          );
        })}
      </div>

      <div className="mlist">
        {shown.length === 0 && (
          <p className="hint mempty">{inSeg.length > 0 ? "Alles erledigt! 🎉" : `Keine Aufgaben für ${segName.toLowerCase()}.`}</p>
        )}
        {shown.map((i) => (
          <ChoreCard
            key={i.id} choreId={i.id} emoji={i.emoji} title={i.title} date={date} state={i.state} disabled={disabled}
            sub={i.own ? i.sub : `Für alle · ${i.sub}`} asUserId={person.id}
          />
        ))}
      </div>
    </div>
  );
}
