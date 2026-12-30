"use client";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

const CloseCtx = createContext<() => void>(() => {});
export const useModalClose = () => useContext(CloseCtx);

export function ModalShell({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const dirty = useRef(false);
  // ✕, Escape und Tipp daneben fragen nach, wenn im Formular schon etwas geändert wurde
  const leave = useCallback(() => { if (!dirty.current || window.confirm("Eingaben verwerfen?")) onClose(); }, [onClose]);
  const touch = (t: EventTarget) => { if ((t as Element).closest("form[data-guard]")) dirty.current = true; };
  useEffect(() => {
    // Liegen zwei Dialoge übereinander, schließt Escape nur den oberen
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && [...document.querySelectorAll("[data-modal]")].at(-1) === box.current) leave(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [leave]);
  return (
    <div
      className="scrim" data-modal ref={box} onMouseDown={(e) => e.target === e.currentTarget && leave()}
      onInputCapture={(e) => touch(e.target)} onChangeCapture={(e) => touch(e.target)}
      onClickCapture={(e) => { const b = (e.target as Element).closest('button[type="button"]'); if (b && !b.hasAttribute("aria-expanded") && !b.closest(".actions")) touch(b); }}
    >
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button type="button" className="x" onClick={leave} aria-label="Schließen">✕</button>
        </div>
        <CloseCtx.Provider value={onClose}>{children}</CloseCtx.Provider>
      </div>
    </div>
  );
}

/** Dialog, der beim Laden der Seite offen ist (z. B. aus einem Link heraus). Beim Schließen verschwindet der Zusatz aus der Adresse. */
export function OpenModal({ title, back, children }: { title: string; back: string; children: ReactNode }) {
  const router = useRouter();
  const [open, setOpen] = useState(true);
  return open && <ModalShell title={title} onClose={() => { setOpen(false); router.replace(back); }}>{children}</ModalShell>;
}

export function ModalButton({
  label, title, className = "btn", children,
}: { label: ReactNode; title: string; className?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>{label}</button>
      {open && <ModalShell title={title} onClose={() => setOpen(false)}>{children}</ModalShell>}
    </>
  );
}
