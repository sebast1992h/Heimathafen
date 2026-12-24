"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

/** Handy: seltene Knöpfe wandern unter „⋯“. Auf größeren Geräten stehen sie wie bisher in der Zeile. */
export function More({ children, badge = 0 }: { children: ReactNode; badge?: number }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [open]);
  return (
    <div className="more" ref={ref}>
      <button type="button" className="pill round more-btn" aria-expanded={open} aria-label="Weitere Aktionen" onClick={() => setOpen(!open)}>
        ⋯{badge > 0 && <span className="cnt">{badge}</span>}
      </button>
      {/* Ein Link schließt das Menü; Dialoge liegen darin, deshalb bleibt es für Knöpfe offen. */}
      <div className={`more-panel${open ? " open" : ""}`} onClick={(e) => { if ((e.target as HTMLElement).closest("a")) setOpen(false); }}>{children}</div>
    </div>
  );
}

/** Handy: Filter u. Ä. sind eingeklappt und öffnen sich über einen Knopf. */
export function Fold({ label, count = 0, className = "", children }: { label: string; count?: number; className?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="pill round fold-btn" aria-expanded={open} onClick={() => setOpen(!open)}>
        {label}{count > 0 && <span className="cnt">{count}</span>} {open ? "▴" : "▾"}
      </button>
      <div className={`fold${open ? " open" : ""} ${className}`}>{children}</div>
    </>
  );
}

/** Handy: Umschalter (Tag/Woche/Monat, Plan/Rezepte) als platzsparendes Auswahlfeld. */
export function ViewSelect({ label, value, options }: { label: string; value: string; options: [string, string, string][] }) {
  const router = useRouter();
  return (
    <select className="viewselect" aria-label={label} value={value} onChange={(e) => router.push(options.find(([k]) => k === e.target.value)![2])}>
      {options.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
    </select>
  );
}

/** Wischzeile: holt den gewählten Eintrag ins Bild. */
export function SwipeRow({ className, label, children }: { className: string; label?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = ref.current, on = box?.querySelector<HTMLElement>(".on");
    const scroller = box && (box.scrollWidth > box.clientWidth ? box : box.parentElement);
    if (!on || !scroller) return;
    const a = on.getBoundingClientRect(), b = scroller.getBoundingClientRect();
    if (a.left < b.left || a.right > b.right) scroller.scrollLeft += a.left - b.left - (b.width - a.width) / 2;
  });
  return <div className={className} ref={ref} aria-label={label}>{children}</div>;
}
