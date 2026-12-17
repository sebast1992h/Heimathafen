"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

const CloseCtx = createContext<() => void>(() => {});
export const useModalClose = () => useContext(CloseCtx);

export function ModalShell({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="scrim" data-modal onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button type="button" className="x" onClick={onClose} aria-label="Schließen">✕</button>
        </div>
        <CloseCtx.Provider value={onClose}>{children}</CloseCtx.Provider>
      </div>
    </div>
  );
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
