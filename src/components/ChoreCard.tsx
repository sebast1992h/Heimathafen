"use client";
import { useState, useTransition } from "react";
import { toggleChore } from "@/app/actions";

export function ChoreCard({
  choreId, emoji, title, sub, date, state, disabled, asUserId,
}: {
  choreId: number; emoji: string | null; title: string; sub: string; date: string;
  state: "open" | "pending" | "done"; disabled: boolean; asUserId?: number;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <button
      type="button"
      className={`card ${state}${pending ? " busy" : ""}`}
      disabled={disabled || pending}
      aria-pressed={state !== "open"}
      onClick={() =>
        start(async () => {
          const r = await toggleChore(choreId, date, asUserId);
          setError("error" in r ? r.error : "");
        })
      }
    >
      <span className="em">{emoji}</span>
      <span className="ct">
        <b>{title}</b>
        <small className={error ? "err" : ""}>{error || (state === "pending" ? "Wartet auf Freigabe" : sub)}</small>
      </span>
      <span className="chk">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 12.5 4 4 8-9" /></svg>
      </span>
    </button>
  );
}
