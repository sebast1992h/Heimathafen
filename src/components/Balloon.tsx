"use client";

import type { ReactNode, SyntheticEvent } from "react";
import { play } from "@/lib/fx-scenes";
import type { BirthdayPerson } from "@/lib/effects-core";
import { useFx } from "./Fx";

export const birthdayText = (p: BirthdayPerson) => (p.age ? `🎂 ${p.name} wird heute ${p.age}` : `🎂 ${p.name} hat heute Geburtstag`);

/** Hängt am Geburtstag einen kleinen Ballon an das Bild der Person. Antippen lässt die Ballons steigen. */
export function Balloon({ name, size, children }: { name: string; size: "sm" | "md" | "lg"; children: ReactNode }) {
  const who = useFx().birthdays.find((p) => p.name === name);
  if (!who) return <>{children}</>;
  // Das Bild steckt oft in einem Knopf oder Link: der Tipp auf den Ballon gehört nur dem Ballon
  const go = (e: SyntheticEvent) => { e.preventDefault(); e.stopPropagation(); play({ kind: "geburtstag", text: birthdayText(who) }); };
  return (
    <span className={`hasballoon ${size}`}>
      {children}
      <span className="balloon" role="button" tabIndex={0} aria-label={`${name} hat heute Geburtstag`} title="Geburtstag!"
        onClick={go} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") go(e); }}>
        <svg viewBox="0 0 20 32" aria-hidden><path d="M10 22c-2 3 3 4 0 9" fill="none" stroke="#7a8096" strokeWidth="1.2" /><path d="M10 21C4 18 2 13.5 2 9.5A8 8.5 0 0 1 18 9.5C18 13.500 16 18 10 21Z" fill="#ff6b98" /><ellipse cx="6.8" cy="6.6" rx="1.8" ry="2.6" fill="#fff" opacity=".7" /><path d="M10 20.500l-2 2.600h4z" fill="#c93d6e" /></svg>
      </span>
    </span>
  );
}
