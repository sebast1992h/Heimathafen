"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type CSSProperties } from "react";
import { useSafeTransition } from "@/lib/use-safe-transition";
import { Avatar } from "./Avatar";
import { ModalButton, ModalShell } from "./Modal";
import { NoteForm } from "./Post";
import { ActionButton } from "./ActionForm";
import { ChoreForm, EventForm, RewardForm, UnlockForm } from "./Forms";
import { lock, setFilter } from "@/app/actions";
import { colorVars } from "@/lib/colors";
import type { Person } from "@/lib/types";

const svg = (d: React.ReactNode) => <svg viewBox="0 0 24 24" aria-hidden>{d}</svg>;
const ICONS = {
  kalender: svg(<><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4" /></>),
  aufgaben: svg(<><circle cx="12" cy="12" r="9" /><path d="m8 12.5 2.8 2.8L16 9.5" /></>),
  schaetze: svg(<><path d="M6 4h12l4 6-10 11L2 10z" /><path d="M2 10h20M9 4l-2 6 5 11 5-11-2-6" /></>),
  essen: svg(<><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4.5" /></>),
  stundenplan: svg(<><rect x="4" y="3" width="16" height="18" rx="3" /><path d="M8 8h8M8 12h8M8 16h5" /></>),
  listen: svg(<><path d="M9 6h12M9 12h12M9 18h12" /><circle cx="4.5" cy="6" r="1" /><circle cx="4.5" cy="12" r="1" /><circle cx="4.5" cy="18" r="1" /></>),
  tiere: svg(<><circle cx="6.5" cy="10" r="1.8" /><circle cx="10.5" cy="5.8" r="1.8" /><circle cx="15.5" cy="5.8" r="1.8" /><circle cx="19" cy="10" r="1.8" /><path d="M12.8 11c-2.7 0-5.6 3.2-5.6 5.6 0 1.7 1.3 2.5 2.7 2.5 1 0 1.9-.5 2.9-.5s1.9.5 2.9.5c1.4 0 2.7-.8 2.7-2.5 0-2.4-2.9-5.6-5.6-5.6z" /></>),
  tafel: svg(<><rect x="3" y="3" width="8" height="10" rx="2" /><rect x="13" y="3" width="8" height="6" rx="2" /><rect x="13" y="11" width="8" height="10" rx="2" /><rect x="3" y="15" width="8" height="6" rx="2" /></>),
  verwaltung: svg(<><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" /></>),
};
const ITEMS = [
  { href: "/kalender", label: "Kalender", icon: ICONS.kalender },
  { href: "/aufgaben", label: "Aufgaben", icon: ICONS.aufgaben },
  { href: "/stundenplan", label: "Stundenplan", icon: ICONS.stundenplan },
  { href: "/schaetze", label: "Schätze", icon: ICONS.schaetze },
  { href: "/essen", label: "Essen", icon: ICONS.essen },
  { href: "/listen", label: "Listen", icon: ICONS.listen },
  { href: "/tiere", label: "Tiere", icon: ICONS.tiere },
];

export function Nav({ showTimetable = true, showBoard = false }: { showTimetable?: boolean; showBoard?: boolean }) {
  const path = usePathname();
  return (
    <nav className="side" aria-label="Bereiche">
      {[...(showBoard ? [{ href: "/tafel", label: "Tafel", icon: ICONS.tafel }] : []), ...ITEMS.filter((i) => showTimetable || i.href !== "/stundenplan")].map((i) => (
        <Link key={i.href} href={i.href} className="nav" aria-current={path.startsWith(i.href) ? "page" : undefined}>
          {i.icon}
          <span>{i.label}</span>
        </Link>
      ))}
    </nav>
  );
}

export function Clock({ tz, initial }: { tz: string; initial: string }) {
  const [t, setT] = useState(initial);
  useEffect(() => {
    const tick = () =>
      setT(new Intl.DateTimeFormat("de-DE", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date()));
    tick();
    const id = setInterval(tick, 10_000);
    return () => clearInterval(id);
  }, [tz]);
  return <span>{t}</span>;
}

export function PersonFilter({ people, filterId, meId, progress }: { people: Person[]; filterId: number | null; meId: number; progress: Record<number, { done: number; total: number }> }) {
  const [, start] = useSafeTransition();
  // Am Handy zeigt "Aufgaben" ohne Auswahl die angemeldete Person: dann deren Avatar hervorheben
  const meMode = filterId === null && usePathname().startsWith("/aufgaben");
  const set = (id: number | null) => start(async () => { await setFilter(id); });
  const [open, setOpen] = useState(false);
  const shown = people.find((p) => p.id === (filterId ?? (meMode ? meId : null)));
  const pick = (id: number | null) => { setOpen(false); set(id); };
  const face = (p: Person) => progress[p.id]?.total ? (
    <span className="pring" style={{ ...colorVars(p.colorKey), "--p": Math.round((progress[p.id].done / progress[p.id].total) * 100) } as CSSProperties}><Avatar p={p} size="md" /></span>
  ) : <Avatar p={p} size="md" />;
  const everyone = <svg viewBox="0 0 24 24" aria-hidden><circle cx="9" cy="8" r="3" /><circle cx="17" cy="9" r="2.4" /><path d="M3 19c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5M15 14c3 0 6 1.4 6 4.5" /></svg>;
  return (
    <>
    {/* Handy: ein Knopf mit der gewählten Person statt aller Bilder */}
    <button type="button" className="whobtn" onClick={() => setOpen(true)} aria-label={`Person wählen, gewählt: ${shown?.name ?? "Alle"}`}>
      {shown ? face(shown) : <span className="allbtn on">{everyone}</span>}<span aria-hidden>▾</span>
    </button>
    {open && (
      <ModalShell title="Wen anzeigen?" onClose={() => setOpen(false)}>
        <div className="wholist">
          <button type="button" className={filterId === null ? "on" : ""} aria-pressed={filterId === null} onClick={() => pick(null)}><span className="allbtn">{everyone}</span><b>Alle</b></button>
          {people.map((p) => (
            <button type="button" key={p.id} className={filterId === p.id ? "on" : ""} aria-pressed={filterId === p.id} onClick={() => pick(p.id)} style={colorVars(p.colorKey)}>
              {face(p)}<b>{p.name}</b>
              {progress[p.id]?.total ? <small>{progress[p.id].done} von {progress[p.id].total} erledigt</small> : null}
            </button>
          ))}
        </div>
      </ModalShell>
    )}
    <div className={`avatars${meMode ? " has-me" : ""}`}>
      <button type="button" className={`allbtn${filterId === null ? " on" : ""}`} onClick={() => set(null)} aria-label="Alle anzeigen">
        <svg viewBox="0 0 24 24" aria-hidden><circle cx="9" cy="8" r="3" /><circle cx="17" cy="9" r="2.4" /><path d="M3 19c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5M15 14c3 0 6 1.4 6 4.5" /></svg>
      </button>
      {people.map((p) => (
        <button
          key={p.id} type="button"
          className={`avbtn${filterId === p.id ? " on" : ""}${filterId !== null && filterId !== p.id ? " dim" : ""}${meMode && p.id === meId ? " me" : ""}`}
          onClick={() => set(filterId === p.id ? null : p.id)}
          aria-label={p.name} aria-pressed={filterId === p.id}
        >
          {progress[p.id]?.total ? (
            // Ring um das Bild: schließt sich in der Personenfarbe, je mehr Tagesaufgaben erledigt sind
            <span
              className="pring" style={{ ...colorVars(p.colorKey), "--p": Math.round((progress[p.id].done / progress[p.id].total) * 100) } as CSSProperties}
              title={`${p.name}: ${progress[p.id].done} von ${progress[p.id].total} Aufgaben erledigt`}
            >
              <Avatar p={p} size="lg" />
            </span>
          ) : (
            <Avatar p={p} size="lg" />
          )}
        </button>
      ))}
    </div>
    </>
  );
}

export function LockButton({ canEdit }: { canEdit: boolean }) {
  return canEdit ? (
    <ActionButton action={lock} className="iconbtn">🔓</ActionButton>
  ) : (
    <ModalButton label="🔒" title="Bearbeiten entsperren" className="iconbtn"><UnlockForm /></ModalButton>
  );
}

export function Fab({ mode, people, today, capture, post }: { mode: "edit" | "unlock" | "denied"; people: Person[]; today: string; capture: boolean; post: { meId: number; isDisplay: boolean; phrases: string[] } | null }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"event" | "chore" | "reward" | "note">("event");
  const [writing, setWriting] = useState(false); // ohne Bearbeiten-Rechte: erst wählen, dann schreiben
  const path = usePathname();
  const [tucked, setTucked] = useState(false);
  // Handy: beim Runterscrollen macht der Plus-Knopf Platz, damit er nichts verdeckt
  useEffect(() => {
    const last = new WeakMap<Element, number>();
    // Nur eigenes Wischen zählt: Der Kalender rollt beim Öffnen selbst zur Uhrzeit, der Knopf bleibt dann da
    let byHand = false;
    const hand = () => { byHand = true; };
    const tap = () => { byHand = false; };
    const onScroll = (e: Event) => {
      const el = e.target;
      if (!(el instanceof Element) || el.closest("[data-modal]")) return; // Scrollen im Dialog zählt nicht
      const before = last.get(el) ?? 0, now = el.scrollTop;
      if (Math.abs(now - before) < 8) return;
      last.set(el, now);
      if (now < before) setTucked(false);
      else if (byHand && now > 40) setTucked(true);
    };
    const events = [["scroll", onScroll], ["pointerdown", tap], ["touchmove", hand], ["wheel", hand]] as const;
    for (const [n, fn] of events) document.addEventListener(n, fn, { capture: true, passive: true });
    return () => { for (const [n, fn] of events) document.removeEventListener(n, fn, true); };
  }, []);
  useEffect(() => setTucked(false), [path]);
  if (path.startsWith("/verwaltung") || path.startsWith("/konto") || path.startsWith("/erfassen") || path.startsWith("/hilfe") || path.startsWith("/alltag")) return null; // dort gibt es nichts anzulegen
  const title = mode === "edit" ? "Neu anlegen" : writing ? "Zettel schreiben" : mode === "unlock" ? "Bearbeiten entsperren" : post ? "Neu" : "Nur für Eltern";
  const note = post && <NoteForm people={people} {...post} />;
  return (
    <>
      <button type="button" className={`fab${tucked ? " tucked" : ""}`} onClick={() => { setWriting(false); setOpen(true); }} aria-label="Neu anlegen">+</button>
      {open && (
        <ModalShell title={title} onClose={() => setOpen(false)}>
          {mode === "edit" && (
            <>
              <div className="tabs" role="tablist">
                {([["event", "Termin"], ["chore", "Aufgabe"], ["reward", "Schatz"], ...(post ? [["note", "Zettel"] as const] : [])] as const).map(([k, l]) => (
                  <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>
                ))}
              </div>
              {capture && tab !== "note" && <p><Link className="btn" href="/erfassen" onClick={() => setOpen(false)}>✨ Aus Foto oder Text</Link></p>}
              {tab === "event" && <EventForm people={people} today={today} />}
              {tab === "chore" && <ChoreForm people={people} today={today} />}
              {tab === "reward" && <RewardForm />}
              {tab === "note" && note}
            </>
          )}
          {mode !== "edit" && writing && note}
          {mode !== "edit" && !writing && post && <p><button type="button" className="btn primary" onClick={() => setWriting(true)}>✉️ Zettel schreiben</button></p>}
          {mode === "unlock" && !writing && <UnlockForm />}
          {mode === "denied" && !writing && <p className="lead">{post ? "Termine, Aufgaben und Schätze" : "Neue Einträge"} legt ein Elternteil an. Frag kurz nach.</p>}
        </ModalShell>
      )}
    </>
  );
}

/** Lädt die Seite neu, sobald der Server eine Änderung meldet (Server-Sent Events). Zur Sicherheit zusätzlich alle 60 Sekunden. */
export function AutoRefresh({ fallbackSeconds = 60 }: { fallbackSeconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let pending = false;
    const go = () => {
      if (document.hidden) { pending = true; return; }
      if (document.querySelector("[data-modal]")) { timer = setTimeout(go, 2000); return; } // offene Formulare nicht stören
      pending = false;
      // Ist der Server weg, bleibt die Seite einfach stehen, statt durch eine Fehlerseite ersetzt zu werden
      fetch("/sw.js", { method: "HEAD", cache: "no-store" }).then((r) => { if (r.ok) router.refresh(); }).catch(() => {});
    };
    const soon = () => { clearTimeout(timer); timer = setTimeout(go, 250); };
    let es: EventSource | null = null;
    let wasDown = false;
    if (typeof EventSource !== "undefined") {
      es = new EventSource("/api/live");
      es.addEventListener("change", () => { window.dispatchEvent(new Event("hh-live")); soon(); }); // „hh-live“: für das Wanddisplay
      es.onopen = () => { if (wasDown) { wasDown = false; window.dispatchEvent(new Event("hh-live")); soon(); } }; // nach Verbindungsabbruch nachholen
      es.onerror = () => { wasDown = true; };
    }
    const poll = setInterval(() => go(), fallbackSeconds * 1000);
    const back = () => { if (!document.hidden && pending) soon(); else if (!document.hidden) soon(); };
    window.addEventListener("focus", back);
    document.addEventListener("visibilitychange", back);
    return () => { es?.close(); clearInterval(poll); clearTimeout(timer); window.removeEventListener("focus", back); document.removeEventListener("visibilitychange", back); };
  }, [router, fallbackSeconds]);
  return null;
}
