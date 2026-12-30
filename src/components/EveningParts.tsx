"use client";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { EVENING_IDLE_MS, inEvening, type EveningSettings } from "@/lib/evening-core";
import { slowPage } from "@/lib/board-core";
import { berlinNow } from "./MorningParts";

const OFF_KEY = "hh_evening_off";

/** Soll das Wanddisplay jetzt „Bereit für morgen?“ zeigen? Nach „Für heute fertig“ nicht mehr. */
export function eveningActive(settings: EveningSettings, tz: string): boolean {
  const n = berlinNow(tz);
  if (!inEvening(settings, n.weekday, n.min)) return false;
  try { return localStorage.getItem(OFF_KEY) !== n.date; } catch { return true; /* Speicher gesperrt */ }
}

/** Holt am Wanddisplay im Zeitfenster die Abendansicht (sobald niemand mehr tippt) und verlässt sie danach. */
export function EveningWatcher({ settings, tz, mode, except }: { settings: EveningSettings; tz: string; mode: "enter" | "stay"; except?: string }) {
  const router = useRouter();
  const path = usePathname();
  const last = useRef(0);
  useEffect(() => {
    last.current = Date.now();
    const touch = () => { last.current = Date.now(); };
    const ev = ["pointerdown", "keydown", "wheel", "touchstart", "scroll"] as const;
    for (const e of ev) window.addEventListener(e, touch, { passive: true, capture: true });
    return () => { for (const e of ev) window.removeEventListener(e, touch, { capture: true }); };
  }, []);
  useEffect(() => {
    const check = () => {
      const active = eveningActive(settings, tz);
      if (mode === "stay") { if (!active) router.replace("/"); return; }
      const busy = path === except || slowPage(path) || path === "/konto" || !!document.querySelector("[data-modal]");
      if (active && !busy && Date.now() - last.current >= EVENING_IDLE_MS) router.replace("/abend");
    };
    if (mode === "stay") check();
    const id = setInterval(check, 5000);
    return () => clearInterval(id);
  }, [settings, tz, mode, except, path, router]);
  return null;
}

/** Am Wanddisplay für heute beenden, sonst einfach zurück. */
export function EveningEnd({ tz, auto }: { tz: string; auto: boolean }) {
  const router = useRouter();
  return (
    <button type="button" className="btn" onClick={() => {
      if (auto) { try { localStorage.setItem(OFF_KEY, berlinNow(tz).date); } catch { /* ignorieren */ } }
      if (!auto && window.history.length > 1) router.back(); else router.replace("/");
    }}>{auto ? "Für heute fertig" : "Schließen"}</button>
  );
}
