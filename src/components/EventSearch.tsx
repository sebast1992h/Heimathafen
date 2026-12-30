"use client";
import { useRef, useState } from "react";
import { useSafeTransition } from "@/lib/use-safe-transition";
import { useRouter } from "next/navigation";
import { ModalShell } from "./Modal";
import { searchEvents, type SearchHit } from "@/app/actions";
import { dowLabel, fmtDM } from "@/lib/dates";

export function EventSearch() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [, start] = useSafeTransition();
  const router = useRouter();
  const seq = useRef(0);
  const run = (value: string) => {
    setQ(value);
    const my = ++seq.current;
    if (value.trim().length < 2) { setHits(null); return; }
    start(async () => {
      const r = await searchEvents(value);
      if (my === seq.current) setHits(r);
    });
  };
  return (
    <>
      <button type="button" className="pill round" onClick={() => setOpen(true)} aria-label="Termine suchen">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
      <span className="only-mobile">&nbsp;Suchen</span></button>
      {open && (
        <ModalShell title="Termine suchen" onClose={() => setOpen(false)}>
          <input className="searchbox" autoFocus value={q} onChange={(e) => run(e.target.value)} placeholder="Titel, Ort oder Person …" aria-label="Suchbegriff" autoComplete="off" />
          {hits !== null && hits.length === 0 && <p className="hint">Nichts gefunden.</p>}
          <div className="hits">
            {hits?.map((h) => (
              <button type="button" key={h.key + h.date} className="hit" onClick={() => { setOpen(false); router.push(`/kalender?v=day&d=${h.date}${h.hidden ? "&a=1" : ""}`); }}>
                <span className="hd">{dowLabel(h.date)}<b>{fmtDM(h.date)}</b></span>
                <span className="ht"><b>{h.emoji} {h.title}</b><small>{[h.when, h.place, h.who].filter(Boolean).join(" · ")}</small></span>
              </button>
            ))}
          </div>
          {hits === null && <p className="hint">Mindestens zwei Buchstaben. Gesucht wird 90 Tage zurück und gut ein Jahr voraus, Serien zeigen den nächsten Termin.</p>}
        </ModalShell>
      )}
    </>
  );
}
