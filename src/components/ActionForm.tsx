"use client";
import { useRef, useState, type ReactNode } from "react";
import { useSafeTransition } from "@/lib/use-safe-transition";
import type { Result } from "@/lib/types";
import { useModalClose } from "./Modal";
import { PinPrompt } from "./PinPrompt";

export function ActionForm({
  action, submitLabel, extra, children, className, onDone, onNext,
}: {
  action: (fd: FormData) => Promise<Result>;
  submitLabel: string;
  extra?: ReactNode;
  children: ReactNode;
  className?: string;
  onDone?: () => void; // statt den Dialog zu schließen
  onNext?: () => void; // mehrstufig: Absenden geht zum nächsten Schritt statt zu speichern
}) {
  const close = useModalClose();
  const [pending, start] = useSafeTransition();
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const last = useRef<FormData | null>(null);
  const send = (fd: FormData, retry = false) => {
    last.current = fd;
    setError(null);
    start(async () => {
      const r = await action(fd);
      if ("error" in r) { if (r.locked && !retry) setLocked(true); else setError(r.error); }
      else (onDone ?? close)();
    });
  };
  return (
    <>
    <form
      data-guard
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        if (onNext) onNext();
        else send(new FormData(e.currentTarget));
      }}
    >
      {children}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="actions">
        {extra}
        <button className="btn primary" disabled={pending}>{pending ? "Einen Moment …" : submitLabel}</button>
      </div>
    </form>
    {locked && <PinPrompt onClose={() => { setLocked(false); setError("Noch nicht gespeichert. Deine Eingaben sind noch da."); }} onUnlocked={() => { setLocked(false); if (last.current) send(last.current, true); }} />}
    </>
  );
}

export function ActionButton({
  action, className = "btn", confirm, keepOpen, children,
}: { action: () => Promise<Result>; className?: string; confirm?: string; keepOpen?: boolean; children: ReactNode }) {
  const close = useModalClose();
  const [pending, start] = useSafeTransition();
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const run = (retry = false) => {
    setError(null);
    start(async () => {
      const r = await action();
      if ("error" in r) { if (r.locked && !retry) setLocked(true); else setError(r.error); }
      else if (!keepOpen) close();
    });
  };
  return (
    <>
      <button
        type="button"
        className={className}
        disabled={pending}
        onClick={() => {
          if (confirm && !window.confirm(confirm)) return;
          run();
        }}
      >
        {children}
      </button>
      {error && <span className="form-error" role="alert">{error}</span>}
      {locked && <PinPrompt onClose={() => setLocked(false)} onUnlocked={() => { setLocked(false); run(true); }} />}
    </>
  );
}
