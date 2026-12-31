"use client";
import Link from "next/link";
import { useCallback, useRef, useState, type ReactNode } from "react";
import { useSafeTransition } from "@/lib/use-safe-transition";
import { skipChore, toggleChore } from "@/app/actions";
import { throwConfetti } from "@/lib/confetti";
import { useFx } from "./Fx";
import { ActionButton } from "./ActionForm";
import { Confetti } from "./Confetti";
import { WhoDialog } from "./WhoDialog";
import { ModalButton } from "./Modal";
import { ChoreForm } from "./Forms";
import type { Chore } from "@/db/schema";
import type { Person } from "@/lib/types";

/** Offene Aufgabe von heute auslassen; `person` mit allen offenen Aufgaben, z. B. wenn ein Kind krank ist. */
export type SkipInfo = { once?: boolean; person?: { name: string; open: number } };

function SkipBox({ choreId, skip }: { choreId: number; skip: SkipInfo }) {
  const p = skip.person;
  return (
    <div className="skipbox">
      <p><b>Passt heute nicht?</b> Ohne Punkte. {skip.once ? "Morgen" : "Beim nächsten Mal"} steht sie wieder da.</p>
      <ActionButton action={() => skipChore(choreId)} className="btn small">⏭️ Für heute auslassen</ActionButton>
      {p && p.open > 1 && <ActionButton action={() => skipChore(choreId, true)} className="btn small" confirm={`Alle ${p.open} offenen Aufgaben von ${p.name} für heute auslassen?`}>Alle {p.open} offenen von {p.name} auslassen</ActionButton>}
    </div>
  );
}

export function ChoreCard({
  choreId, emoji, title, sub, date, state, disabled, asUserId, href, ask, by, edit, skip,
}: {
  choreId: number; emoji: string | null; title: string; sub: string; date: string;
  state: "open" | "pending" | "done"; disabled: boolean; asUserId?: number;
  ask?: { people: Person[]; points: number }; // allgemeine Aufgabe mit Punkten: vor dem Abhaken fragen, wer es war
  by?: string; // wer eine allgemeine Aufgabe erledigt hat
  edit?: { chore: Chore; people: Person[]; today: string; skip?: SkipInfo }; // Eltern: Stift neben der Karte
  skip?: SkipInfo; // Eltern, ohne Bearbeiten: nur der Knopf zum Auslassen
  href?: string; // Aufgabe erledigt sich woanders (Packliste): Antippen führt dorthin
}) {
  const [pending, start] = useSafeTransition();
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [won, setWon] = useState("");
  const [asking, setAsking] = useState(false);
  const closeAsk = useCallback(() => setAsking(false), []);
  const card = useRef<HTMLButtonElement>(null);
  const { konfetti } = useFx().on;
  const toggle = (as?: number) => {
    const from = card.current?.getBoundingClientRect() ?? null; // vor dem Abhaken, danach kann die Karte woanders sein
    start(async () => {
      const r = await toggleChore(choreId, date, as);
      setError("error" in r ? r.error : "");
      setNote("error" in r ? "" : r.note ?? "");
      setWon("error" in r ? "" : r.win ?? "");
      if (!("error" in r) && r.cheer && konfetti) throwConfetti(from, r.cheer === "big" || !!r.win);
    });
  };
  const tap = () => {
    if (!ask || state !== "open") return toggle(asUserId);
    if (ask.people.length === 1) return toggle(ask.people[0].id);
    setAsking(true);
  };
  const inner = (
    <>
      <span className="em">{emoji}</span>
      <span className="ct">
        <b>{title}</b>
        <small className={error ? "err" : ""}>{error || (won ? `🎉 Schatzkarte geschafft: ${won}` : state === "pending" ? `Wartet auf Freigabe${by ? ` · ${by}` : ""}` : note && state === "done" ? note : by && state === "done" ? `${by} · ${sub}` : sub)}</small>
      </span>
      <span className={`chk${href && state === "open" ? " go" : ""}`}>
        {href && state === "open" ? "›" : <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 12.5 4 4 8-9" /></svg>}
      </span>
    </>
  );
  const withEdit = (card: ReactNode) => (edit ? (
    <div className="cardrow">
      {card}
      <ModalButton label={<svg viewBox="0 0 24 24" aria-label={`${title} bearbeiten`} role="img"><path d="M4 20h4L19 9l-4-4L4 16z M13.5 6.5l4 4" /></svg>} title="Aufgabe bearbeiten" className="cardedit">
        {edit.skip && <SkipBox choreId={choreId} skip={edit.skip} />}
        <ChoreForm chore={edit.chore} people={edit.people} today={edit.today} />
      </ModalButton>
    </div>
  ) : skip ? (
    <div className="cardrow">
      {card}
      <ModalButton label={<svg viewBox="0 0 24 24" aria-label={`${title} auslassen`} role="img"><path d="M5 5l8 7-8 7z M18 5v14" /></svg>} title={`${emoji ?? ""} ${title}`.trim()} className="cardedit">
        <SkipBox choreId={choreId} skip={skip} />
      </ModalButton>
    </div>
  ) : card);
  if (href) return <Link href={href} className={`card ${state}`}>{inner}</Link>;
  return withEdit(
    <>
    <button
      type="button"
      ref={card}
      className={`card ${state}${pending ? " busy" : ""}`}
      disabled={disabled || pending}
      aria-pressed={state !== "open"}
      onClick={tap}
    >
      {inner}
    </button>
    {asking && ask && <WhoDialog task={`${emoji ?? ""} ${title}`.trim()} points={ask.points} people={ask.people} onClose={closeAsk} onPick={(id) => { setAsking(false); toggle(id); }} />}
    </>,
  );
}
