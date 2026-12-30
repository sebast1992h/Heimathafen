"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { berlinNow } from "@/components/MorningParts";
import { eveningActive } from "@/components/EveningParts";
import type { EveningSettings } from "@/lib/evening-core";
import { framePhase, type BoardSettings } from "@/lib/board-core";
import { frameState, inSleep, type FrameSettings, type FrameState } from "@/lib/frame-core";
import { inMorning, type MorningSettings } from "@/lib/morning-core";

const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

/** Fotorahmen und Ruhemodus fürs Wanddisplay: legt sich über die aktuelle Seite, die erste Berührung blendet nur aus. */
export function FrameOverlay({ settings, morning, evening, photos, tz, mail, board }: { settings: FrameSettings; morning: Pick<MorningSettings, "on" | "start" | "end" | "weekend">; evening?: EveningSettings; photos: string[]; tz: string; mail?: boolean; board?: Pick<BoardSettings, "boardSec" | "photoSec"> | null }) {
  // Mit Familien-Tafel wechseln sich Fotos und Tafel ab; während der Tafel-Phase liegt nichts darüber
  const [showBoard, setShowBoard] = useState(false);
  const router = useRouter();
  const path = usePathname();
  const last = useRef(Date.now());
  const [state, setState] = useState<FrameState>("awake");
  const stateRef = useRef<FrameState>("awake");
  const swallowUntil = useRef(0);
  const visible: FrameState = state === "frame" && showBoard ? "awake" : state;
  useEffect(() => { stateRef.current = visible; }, [visible]);
  useEffect(() => { if (board && state === "frame" && path !== "/tafel") router.replace("/tafel"); }, [board, state, path, router]);
  const [minute, setMinute] = useState(() => berlinNow(tz).min);
  const key = photos.join(",");
  const shuffled = useMemo(() => shuffle(photos), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const [broken, setBroken] = useState<string[]>([]); // nicht ladbare Bilder (z. B. beschädigte Dateien im Ordner) werden übersprungen
  const order = useMemo(() => shuffled.filter((u) => !broken.includes(u)), [shuffled, broken]);
  const skip = useCallback((u: string) => setBroken((b) => (b.includes(u) ? b : [...b, u])), []);
  const [idx, setIdx] = useState(0);
  const [prev, setPrev] = useState<number | null>(null);

  // Ruhe von Home Assistant: selbst abfragen, damit auch bei offenem Dialog (ohne Neuladen) geschaltet wird
  const remote = useRef<number | null>(null); // seit wann, null = aus
  const dismissed = useRef<number | null>(null); // hier schon durch Berühren beendet

  const evaluate = useCallback(() => {
    const n = berlinNow(tz);
    setMinute(n.min);
    if (board) setShowBoard(framePhase(Date.now() - last.current, settings.idleMin, board) === "board");
    setState(frameState({
      sleeping: inSleep(settings, n.min), morning: inMorning(morning, n.weekday, n.min) || (!!evening && eveningActive(evening, tz)), hasPhotos: photos.length > 0,
      frameOn: settings.frameOn, idleMs: Date.now() - last.current, idleMin: settings.idleMin, remote: remote.current !== null,
    }));
  }, [settings, morning, evening, photos.length, tz, board?.boardSec, board?.photoSec]); // eslint-disable-line react-hooks/exhaustive-deps

  const endRemote = useCallback(() => {
    const since = remote.current;
    if (since === null) return;
    dismissed.current = since; remote.current = null;
    fetch("/api/display", { method: "POST", body: JSON.stringify({ since }) }).catch(() => {});
  }, []);

  useEffect(() => {
    let gone = false;
    const load = async () => {
      try {
        const r = await fetch("/api/display", { cache: "no-store" });
        if (!r.ok || gone) return;
        const { since } = (await r.json()) as { since: number | null };
        remote.current = since !== null && since !== dismissed.current ? since : null;
        evaluate();
      } catch { /* Server gerade nicht erreichbar: Stand behalten */ }
    };
    window.addEventListener("hh-live", load); // Änderungen meldet AutoRefresh über seine Verbindung
    load();
    const id = setInterval(load, 30_000);
    return () => { gone = true; window.removeEventListener("hh-live", load); clearInterval(id); };
  }, [evaluate]);

  useEffect(() => {
    // Die Berührung, die das Display weckt, darf nichts auf der Seite darunter auslösen
    const touch = (e?: Event) => {
      if (stateRef.current !== "awake") swallowUntil.current = Date.now() + 700;
      if (e && ["pointerdown", "keydown", "touchstart"].includes(e.type)) endRemote(); // bloße Mausbewegung beendet nichts
      last.current = Date.now(); evaluate();
    };
    const swallow = (e: Event) => { if (Date.now() < swallowUntil.current) { e.preventDefault(); e.stopPropagation(); } };
    for (const e of ["click", "pointerup", "touchend", "mouseup"]) window.addEventListener(e, swallow, true);
    const ev = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"] as const;
    for (const e of ev) window.addEventListener(e, touch, { passive: true });
    evaluate();
    const id = setInterval(evaluate, 2000);
    return () => { for (const e of ev) window.removeEventListener(e, touch); for (const e of ["click", "pointerup", "touchend", "mouseup"]) window.removeEventListener(e, swallow, true); clearInterval(id); };
  }, [evaluate, endRemote]);

  // Diashow weiterschalten
  useEffect(() => {
    if (visible !== "frame" || order.length < 2) return;
    const id = setInterval(() => setIdx((i) => { setPrev(i); return (i + 1) % order.length; }), settings.seconds * 1000);
    return () => clearInterval(id);
  }, [visible, order.length, settings.seconds]);
  useEffect(() => { // nächstes Bild vorladen
    if (visible !== "frame" || order.length < 2) return;
    const im = new Image(); const u = order[(idx + 1) % order.length]; im.onerror = () => skip(u); im.src = u;
  }, [visible, idx, order, skip]);

  if (visible === "awake") return null;
  const wake = (e: React.SyntheticEvent) => { e.preventDefault(); e.stopPropagation(); swallowUntil.current = Date.now() + 700; endRemote(); last.current = Date.now(); evaluate(); };

  if (visible === "sleep") {
    // Uhr wandert jede Minute an eine andere Stelle (schont das Display)
    const x = (minute * 37) % 61 + 10, y = (minute * 53) % 61 + 12;
    return (
      <div className="frame sleep" role="presentation" data-frame="sleep" onPointerDown={wake} onTouchStart={wake} onClick={wake}>
        {(settings.sleepMode === "clock" || remote.current !== null) && <div className="sleepclock" style={{ left: `${x}%`, top: `${y}%` }}>{hhmm(minute)}</div>}
      </div>
    );
  }
  if (order.length === 0) return null;
  const cur = order[idx % order.length];
  const old = prev !== null ? order[prev % order.length] : null;
  return (
    <div className="frame" role="presentation" data-frame="photos" onPointerDown={wake} onTouchStart={wake} onClick={wake}>
      {old && old !== cur && <Slide key={`o${prev}`} name={old} out />}
      <Slide key={`c${idx}`} name={cur} onBad={skip} />
      {mail && <div className="framemail" role="img" aria-label="Neue Post">✉️</div>}
      <div className="frameclock">{hhmm(minute)}</div>
    </div>
  );
}

function Slide({ name, out, onBad }: { name: string; out?: boolean; onBad?: (u: string) => void }) {
  const src = name;
  return (
    <div className={`slide${out ? " out" : ""}`}>
      <div className="slidebg" style={{ backgroundImage: `url(${src})` }} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" onError={() => onBad?.(name)} />
    </div>
  );
}
