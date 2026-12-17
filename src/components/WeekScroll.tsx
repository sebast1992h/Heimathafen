"use client";
import { useEffect, useRef, type ReactNode } from "react";

export function WeekScroll({ focusMin, children }: { focusMin: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    const cell = el?.querySelector<HTMLElement>(".hcell");
    if (!el || !cell) return;
    el.scrollTop = Math.max(0, (focusMin - 360) / 60 - 0.5) * cell.getBoundingClientRect().height;
    // nur beim ersten Anzeigen, nicht bei jeder Aktualisierung
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <div className="weekwrap" ref={ref}>{children}</div>;
}
