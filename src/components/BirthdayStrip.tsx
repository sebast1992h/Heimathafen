"use client";

import { useEffect, useRef } from "react";
import type { BirthdayItem } from "@/lib/birthdays";

export function BirthdayStrip({ birthdays }: { birthdays: BirthdayItem[] }) {
  const desktopRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const viewport = desktopRef.current;
    const track = trackRef.current;
    if (!viewport || !track) return;

    const sets = track.querySelectorAll<HTMLElement>(".birthday-set");
    const first = sets[0];
    const second = sets[1];
    if (!first || !second) return;

    let frame = 0;
    let offset = 0;
    let paused = false;
    let previous = 0;

    const update = () => {
      const desktop = window.matchMedia("(min-width: 768px)").matches;
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const gap = parseFloat(getComputedStyle(track).gap) || 0;
      const resetAt = first.offsetWidth + gap;
      const fits = first.offsetWidth <= viewport.clientWidth;

      second.style.display = desktop && !fits ? "flex" : "none";
      if (!desktop || fits || reduceMotion) {
        track.style.transform = "translate3d(0, 0, 0)";
        return false;
      }
      return true;
    };

    const animate = (now: number) => {
      const canAnimate = update();
      if (canAnimate && !paused) {
        const elapsed = previous ? Math.min(now - previous, 40) : 0;
        offset += elapsed * 0.012;
        const gap = parseFloat(getComputedStyle(track).gap) || 0;
        const resetAt = first.offsetWidth + gap;
        if (offset >= resetAt) offset = 0;
        track.style.transform = `translate3d(${-offset}px, 0, 0)`;
      }
      previous = now;
      frame = window.requestAnimationFrame(animate);
    };

    const pause = () => { paused = true; };
    const resume = () => { paused = false; previous = 0; };
    viewport.addEventListener("mouseenter", pause);
    viewport.addEventListener("mouseleave", resume);

    const observer = new ResizeObserver(() => {
      update();
    });
    observer.observe(viewport);
    observer.observe(first);
    frame = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(frame);
      viewport.removeEventListener("mouseenter", pause);
      viewport.removeEventListener("mouseleave", resume);
      observer.disconnect();
    };
  }, [birthdays]);

  if (!birthdays.length) return null;

  const today = birthdays.filter((birthday) => birthday.daysUntil === 0);
  const tomorrow = birthdays.filter((birthday) => birthday.daysUntil === 1);
  const future = new Map<number, BirthdayItem[]>();
  for (const birthday of birthdays.filter((item) => item.daysUntil > 1)) {
    future.set(birthday.daysUntil, [...(future.get(birthday.daysUntil) ?? []), birthday]);
  }

  const desktopGroups = [
    today.length ? { key: "today", className: "today", label: `Geburtstag: ${today.map((item) => item.name).join(", ")}` } : null,
    tomorrow.length ? { key: "tomorrow", className: "", label: `Morgen Geburtstag: ${tomorrow.map((item) => item.name).join(", ")}` } : null,
    ...[...future.entries()].map(([days, items]) => ({
      key: `future-${days}`,
      className: "",
      label: `${items.map((item) => item.name).join(", ")} in ${days} Tagen`,
    })),
  ].filter((group): group is { key: string; className: string; label: string } => group !== null);

  const next = birthdays[0];
  const mobileSummary = today.length
    ? "🎂 Geburtstag"
    : tomorrow.length
      ? "🎂 Morgen"
      : `🎂 in ${next.daysUntil} Tagen`;

  return (
    <>
      <div ref={desktopRef} className="birthdays birthdays-desktop" aria-label="Kommende Geburtstage">
        <div ref={trackRef} className="birthday-track">
          <div className="birthday-set">
            {desktopGroups.map((group) => (
              <span key={group.key} className={`birthday${group.className ? ` ${group.className}` : ""}`}>
                <span aria-hidden="true">🎂</span>
                {group.label}
              </span>
            ))}
          </div>
          <div className="birthday-set" aria-hidden="true">
            {desktopGroups.map((group) => (
              <span key={group.key} className={`birthday${group.className ? ` ${group.className}` : ""}`}>
                <span aria-hidden="true">🎂</span>
                {group.label}
              </span>
            ))}
          </div>
        </div>
      </div>
      <details className="birthdays-mobile">
        <summary aria-label="Kommende Geburtstage">{mobileSummary}</summary>
        <div className="birthday-mobile-panel" aria-label="Kommende Geburtstage">
          {desktopGroups.map((group) => (
            <span key={group.key} className={`birthday-mobile-item${group.className ? " today" : ""}`}>
              {group.label}
            </span>
          ))}
        </div>
      </details>
    </>
  );
}
