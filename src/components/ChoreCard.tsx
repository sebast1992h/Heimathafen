"use client";
import Link from "next/link";
import { useCallback, useState, type ReactNode } from "react";
import { useSafeTransition } from "@/lib/use-safe-transition";
import { toggleChore } from "@/app/actions";
import { Confetti } from "./Confetti";
import { WhoDialog } from "./WhoDialog";
import { ModalButton } from "./Modal";
import { ChoreForm } from "./Forms";
import type { Chore } from "@/db/schema";
import type { Person } from "@/lib/types";

export function ChoreCard({
  choreId, emoji, title, sub, date, state, disabled, asUserId, href, ask, by, edit,
}: {
  choreId: number; emoji: string | null; title: string; sub: string; date: string;
  state: "open" | "pending" | "done"; disabled: boolean; asUserId?: number;
  ask?: { people: Person[]; points: number }; // allgemeine Aufgabe mit Punkten: vor dem Abhaken fragen, wer es war
  by?: string; // wer eine allgemeine Aufgabe erledigt hat
  edit?: { chore: Chore; people: Person[]; today: string }; // Eltern: Stift neben der Karte
  href?: string; // Aufgabe erledigt sich woanders (Packliste): Antippen führt dorthin
}) {
  const [pending, start] = useSafeTransition();
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [won, setWon] = useState("");
  const [asking, setAsking] = useState(false);
  const closeAsk = useCallback(() => setAsking(false), []);
  const toggle = (as?: number) =>
    start(async () => {
      const r = await toggleChore(choreId, date, as);
      setError("error" in r ? r.error : "");
      setNote("error" in r ? "" : r.note ?? "");
      setWon("error" in r ? "" : r.win ?? "");
    });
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
        <ChoreForm {...edit} />
      </ModalButton>
    </div>
  ) : card);
  if (href) return <Link href={href} className={`card ${state}`}>{inner}</Link>;
  return withEdit(
    <>
    <button
      type="button"
      className={`card ${state}${pending ? " busy" : ""}`}
      disabled={disabled || pending}
      aria-pressed={state !== "open"}
      onClick={tap}
    >
      {inner}
      {won && <Confetti full />}
    </button>
    {asking && ask && <WhoDialog task={`${emoji ?? ""} ${title}`.trim()} points={ask.points} people={ask.people} onClose={closeAsk} onPick={(id) => { setAsking(false); toggle(id); }} />}
    </>,
  );
}
