"use client";
import { useEffect, useState } from "react";
import { useSafeTransition } from "@/lib/use-safe-transition";
import { usePathname, useRouter } from "next/navigation";
import { togglePack } from "@/app/actions";
import { checkTripItem } from "@/app/trip-actions";
import { slowPage } from "@/lib/board-core";
import { inMorning, type MorningSettings } from "@/lib/morning-core";

const OFF_KEY = "hh_morning_off";
const WD: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

export function berlinNow(tz: string) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute), weekday: WD[p.weekday] ?? 1 };
}

/** Wechselt am Wanddisplay zu den eingestellten Zeiten in die Morgenansicht und danach zurück. `except`: Seite, die offen bleiben darf (Packliste am Abreisetag). */
export function MorningWatcher({ settings, tz, mode, except }: { settings: Pick<MorningSettings, "on" | "start" | "end" | "weekend">; tz: string; mode: "enter" | "stay"; except?: string }) {
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    const check = () => {
      const n = berlinNow(tz);
      const active = inMorning(settings, n.weekday, n.min);
      let dismissed = false;
      try { dismissed = localStorage.getItem(OFF_KEY) === n.date; } catch { /* Speicher gesperrt */ }
      if (mode === "enter") {
        if (active && !dismissed && path !== except && path !== "/morgen" && !slowPage(path) && path !== "/konto" && !document.querySelector("[data-modal]")) router.replace("/morgen");
      } else if (!active || dismissed) router.replace("/");
    };
    check();
    const id = setInterval(check, 15_000);
    return () => clearInterval(id);
  }, [settings, tz, mode, except, path, router]);
  return null;
}

/** Beendet die Morgenansicht für heute. */
export function MorningEnd({ tz, preview }: { tz: string; preview: boolean }) {
  const router = useRouter();
  return (
    <button type="button" className="btn" onClick={() => {
      if (!preview) { try { localStorage.setItem(OFF_KEY, berlinNow(tz).date); } catch { /* ignorieren */ } }
      router.replace("/");
    }}>Morgenansicht beenden</button>
  );
}

export function PackItem({ personId, date, item, done, disabled }: { personId: number; date: string; item: string; done: boolean; disabled: boolean }) {
  const [pending, start] = useSafeTransition();
  const [err, setErr] = useState("");
  return (
    <button type="button" className={`pack${done ? " done" : ""}${pending ? " busy" : ""}`} disabled={disabled || pending} aria-pressed={done}
      title={err} onClick={() => start(async () => { const r = await togglePack(personId, date, item); setErr("error" in r ? r.error : ""); })}>
      <span className="pk">{done ? "✓" : ""}</span>{item}
    </button>
  );
}

/** Eintrag der Packliste in der Morgenansicht am Abreisetag. */
export function TripPackItem({ id, name, qty, done }: { id: number; name: string; qty: number; done: boolean }) {
  const [pending, start] = useSafeTransition();
  const [err, setErr] = useState("");
  return (
    <button type="button" className={`pack${done ? " done" : ""}${pending ? " busy" : ""}`} disabled={pending} aria-pressed={done} title={err}
      onClick={() => start(async () => { const r = await checkTripItem(id, !done); setErr("error" in r ? r.error : ""); })}>
      <span className="pk">{done ? "✓" : ""}</span>{name}{qty > 1 ? ` (${qty}×)` : ""}
    </button>
  );
}
