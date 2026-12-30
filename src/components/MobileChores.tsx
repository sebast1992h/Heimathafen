"use client";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Avatar } from "./Avatar";
import { ChoreCard, type SkipInfo } from "./ChoreCard";
import { ChoreForm, UnlockForm } from "./Forms";
import { DoseButton } from "./PetParts";
import { ModalShell } from "./Modal";
import { colorVars } from "@/lib/colors";
import { addDays } from "@/lib/dates";
import { fmtMinutes } from "@/lib/backlog";
import type { Chore } from "@/db/schema";
import type { Person } from "@/lib/types";

type Seg = "morning" | "day" | "evening";
export type MobileItem = {
  id: number; title: string; emoji: string | null; timeOfDay: Seg; sub: string;
  state: "open" | "pending" | "done"; own: boolean; byMe: boolean; href?: string; chore?: Chore; skip?: SkipInfo; // byMe: von dieser Person erledigt
  pet?: string; // Tieraufgabe ohne Person: steht unter dem Tier
};

export type MobileDose = { medId: number; time: string; timeOfDay: Seg; given: boolean; label: string; sub: string; pet: string };

const SEGS: [Seg, string, string][] = [["morning", "Morgens", "☀️"], ["day", "Tagsüber", "📋"], ["evening", "Abends", "🌙"]];
const HIDE_KEY = "hh_hide_done";
let lastSeg: Seg | null = null; // bleibt beim Wischen zwischen Tagen erhalten

/** Aufgaben einer Person für das Handy: Fortschritt, Umschalter nach Tageszeit, große Karten, Wischen zwischen Tagen. */
export function MobileChores({
  person, balance, minutes, items, date, disabled, hour, newChore,
  doses, dosesLocked, doseAs, children,
}: {
  person: Person; balance: number; minutes: number; items: MobileItem[]; date: string; disabled: boolean; hour: number;
  newChore: { mode: "edit" | "unlock" | "denied"; people: Person[]; today: string };
  doses: MobileDose[]; dosesLocked: boolean; doseAs?: number;
  children?: React.ReactNode;
}) {
  const router = useRouter();
  const touch = useRef<{ x: number; y: number } | null>(null);
  // Fortschritt: eigene Aufgaben plus Aufgaben für alle, die noch offen sind oder von dieser Person erledigt wurden
  const counted = items.filter((i) => i.own || i.state === "open" || i.byMe);
  const done = counted.filter((i) => i.state !== "open").length;
  const initial = useMemo<Seg>(() => {
    const has = (s: Seg) => items.some((i) => i.timeOfDay === s) || doses.some((d) => d.timeOfDay === s);
    if (lastSeg && has(lastSeg)) return lastSeg;
    const now: Seg = hour < 11 ? "morning" : hour < 17 ? "day" : "evening";
    return has(now) ? now : SEGS.map((s) => s[0]).find(has) ?? now;
    // nur beim ersten Anzeigen wählen, später bleibt die Auswahl der Person
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [seg, setSegState] = useState<Seg>(initial);
  const setSeg = (s: Seg) => { lastSeg = s; setSegState(s); };
  const [hideDone, setHideDone] = useState(false);
  const [add, setAdd] = useState(false);
  useEffect(() => {
    try { setHideDone(localStorage.getItem(HIDE_KEY) === "1"); } catch { /* ohne Speicher bleibt es aus */ }
  }, []);
  const toggleHide = () => setHideDone((v) => {
    try { localStorage.setItem(HIDE_KEY, v ? "0" : "1"); } catch { /* egal */ }
    return !v;
  });

  const inSeg = items.filter((i) => i.timeOfDay === seg);
  const shown = inSeg.filter((i) => !hideDone || i.state === "open");
  const segDoses = doses.filter((d) => d.timeOfDay === seg);
  const shownDoses = segDoses.filter((d) => !hideDone || !d.given);
  const petGroups = [...new Set([...shown.map((i) => i.pet), ...shownDoses.map((d) => d.pet)].filter((p): p is string => !!p))].sort((a, b) => a.slice(a.indexOf(" ")).localeCompare(b.slice(b.indexOf(" ")), "de"));
  const card = (i: MobileItem) => (
    <ChoreCard
      key={i.id} choreId={i.id} emoji={i.emoji} title={i.title} date={date} state={i.state} disabled={disabled}
      sub={i.own || i.pet ? i.sub : `Für alle · ${i.sub}`} asUserId={person.id} href={i.href}
      edit={i.chore ? { chore: i.chore, people: newChore.people, today: newChore.today, skip: i.skip } : undefined}
    />
  );
  const segName = SEGS.find((s) => s[0] === seg)![1];

  return (
    <>
      <div
        className="mchores" style={colorVars(person.colorKey)}
        onTouchStart={(e) => { const t = e.touches[0]; touch.current = { x: t.clientX, y: t.clientY }; }}
        onTouchEnd={(e) => {
          const s = touch.current;
          touch.current = null;
          if (!s) return;
          const t = e.changedTouches[0], dx = t.clientX - s.x, dy = t.clientY - s.y;
          if (Math.abs(dx) > 80 && Math.abs(dx) > Math.abs(dy) * 1.6) router.push(`/aufgaben?d=${addDays(date, dx < 0 ? 1 : -1)}`);
        }}
      >
        <div className="mhead">
          <Avatar p={person} size="lg" />
          <div className="mwho">
            <div className="mrow">
              <b className="nm">{person.name}</b>
              <span className="coins"><i className="coin" />{balance}</span>
            </div>
            {counted.length > 0 ? (
              <div className="mrow">
                <span className="mprog" role="progressbar" aria-valuemin={0} aria-valuemax={counted.length} aria-valuenow={done}><i style={{ width: `${(done / counted.length) * 100}%` }} /></span>
                <span className="mcount">{done}/{counted.length}</span>
                {minutes > 0 && <span className="tchip">⏱ {fmtMinutes(minutes)}</span>}
              </div>
            ) : (
              <small className="hint">Keine Aufgaben</small>
            )}
          </div>
          <button type="button" className="iconbtn eye" aria-pressed={hideDone} aria-label={hideDone ? "Erledigte wieder zeigen" : "Erledigte ausblenden"} onClick={toggleHide}>
            <svg viewBox="0 0 24 24" aria-hidden><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />{hideDone && <path d="M4 4l16 16" />}</svg>
          </button>
          <button type="button" className="iconbtn plus" aria-label={`Aufgabe für ${person.name} hinzufügen`} onClick={() => setAdd(true)}>+</button>
        </div>

        <div className="seg" role="tablist" aria-label="Tageszeit">
          {SEGS.map(([k, label, emoji]) => {
            const open = items.filter((i) => i.timeOfDay === k && i.state === "open").length + doses.filter((d) => d.timeOfDay === k && !d.given).length;
            return (
              <button key={k} type="button" role="tab" aria-selected={seg === k} className={seg === k ? "on" : ""} onClick={() => setSeg(k)}>
                <span aria-hidden>{emoji}</span> {label}{open > 0 && <span className="cnt">{open}</span>}
              </button>
            );
          })}
        </div>

        <div className="mlist">
          {shown.length === 0 && shownDoses.length === 0 && (
            <p className="hint mempty">{inSeg.length + segDoses.length > 0 ? "Alles erledigt! 🎉" : `Keine Aufgaben für ${segName.toLowerCase()}.`}</p>
          )}
          {shown.filter((i) => !i.pet).map(card)}
          {petGroups.map((pet) => (
            <Fragment key={pet}>
              <div className="msect">{pet}</div>
              {shown.filter((i) => i.pet === pet).map(card)}
              {shownDoses.filter((d) => d.pet === pet).map((d) => <DoseButton key={`med${d.medId}${d.time}`} medId={d.medId} slot={d.time} label={d.label} sub={d.sub} given={d.given} disabled={dosesLocked} asUserId={doseAs} />)}
            </Fragment>
          ))}
        </div>
        {children}
      </div>
      {add && (
        <ModalShell title={newChore.mode === "edit" ? `Neue Aufgabe für ${person.name}` : newChore.mode === "unlock" ? "Bearbeiten entsperren" : "Nur für Eltern"} onClose={() => setAdd(false)}>
          {newChore.mode === "edit" && <ChoreForm people={newChore.people} today={newChore.today} defaultAssignee={person.id} defaultTimeOfDay={seg} />}
          {newChore.mode === "unlock" && <UnlockForm />}
          {newChore.mode === "denied" && <p className="lead">Neue Aufgaben legt ein Elternteil an. Frag kurz nach.</p>}
        </ModalShell>
      )}
    </>
  );
}
