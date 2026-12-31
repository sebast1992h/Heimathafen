"use client";

import { useEffect, useRef, useState } from "react";
import { silvester } from "@/lib/effects-core";
import { play } from "@/lib/fx-scenes";
import { berlinNow } from "./MorningParts";
import { birthdayText } from "./Balloon";
import { useFx } from "./Fx";

/** Merkt sich pro Gerät, was schon gezeigt wurde. */
function once(key: string): boolean {
  try {
    if (localStorage.getItem(key)) return false;
    localStorage.setItem(key, "1");
  } catch { /* Speicher gesperrt: lieber zeigen */ }
  return true;
}

const STARS = [[3, 12], [6, 34], [2, 58], [8, 81], [18, 4], [34, 7], [52, 3], [71, 6], [88, 4], [96, 17], [93, 39], [97, 63], [91, 84], [64, 96], [29, 95]];

/** Alles, was von selbst oder über den Silvester-Knopf erscheint. */
export function Effects() {
  const { on, tz, birthdays, treasures } = useFx();
  const [now, setNow] = useState<ReturnType<typeof silvester> | null>(null);
  const [lit, setLit] = useState(false);
  const launched = useRef(0);

  // Freigegebene Schätze: je Gerät einmal
  useEffect(() => {
    for (const t of treasures) if (once(`hh-schatz-${t.id}`)) play({ kind: "schatz", text: `${t.name}, ${t.reward} gehört dir!` });
  }, [treasures]);

  // Geburtstag: beim ersten Anzeigen des Tages
  const who = birthdays.map((p) => p.name).join(",");
  useEffect(() => {
    const day = berlinNow(tz).date;
    for (const p of birthdays) if (once(`hh-geburtstag-${day}-${p.name}`)) play({ kind: "geburtstag", text: birthdayText(p) });
  }, [who, tz]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!on.silvester) { setNow(null); return; }
    const check = () => {
      const n = berlinNow(tz), s = silvester(n.date, n.min);
      setNow(s);
      if (s.midnight && once(`hh-neujahr-${n.date}`)) play({ kind: "silvester", seconds: 60 });
    };
    check();
    const id = setInterval(check, 1000);
    return () => clearInterval(id);
  }, [on.silvester, tz]);

  useEffect(() => () => clearTimeout(launched.current), []);

  const launch = () => {
    if (lit) return;
    setLit(true); // erst brennt die Lunte, dann hebt die Rakete ab
    launched.current = window.setTimeout(() => { setLit(false); play({ kind: "silvester", seconds: 20 }); }, 1500);
  };

  if (!now) return null;
  return (
    <>
      {now.stars && <div className="nystars" aria-hidden>{STARS.map(([x, y], i) => <i key={i} style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${(i % 5) * 0.9}s` }} />)}</div>}
      {now.greeting && <div className="nygreet">🥂 Frohes neues Jahr</div>}
      {now.button && (
        <button type="button" className={`rocketbtn${lit ? " lit" : ""}`} onClick={launch} aria-label="Feuerwerk zünden" title="Feuerwerk zünden">
          <svg viewBox="0 0 64 100" aria-hidden>
            <g className="rocket">
              <rect x="30.800" y="40" width="2.400" height="34" rx="1" fill="#b98a55" />
              <path d="M32 4c7 7 9 14 9 22H23c0-8 2-15 9-22Z" fill="#ff5d73" />
              <rect x="23" y="26" width="18" height="22" rx="2" fill="#3da5ff" />
              <path d="M23 33h18v6H23z" fill="#ffd93d" />
              <path d="M23 40l-7 10h7zM41 40l7 10h-7z" fill="#ff5d73" />
              <path className="fuse" d="M41 46c8 1 10 7 7 12" fill="none" stroke="#6b5a48" strokeWidth="1.800" />
              <g className="spark"><circle cx="48" cy="58" r="3.200" fill="#ffd93d" /><path d="M48 51v-3M55 58h3M53 53l2-2M53 63l2 2M43 63l-2 2" stroke="#ffb020" strokeWidth="1.600" strokeLinecap="round" /></g>
            </g>
            <path d="M27 58h10v9c0 3 8 5 8 13v14c0 2-2 4-4 4H23c-2 0-4-2-4-4V80c0-8 8-10 8-13Z" fill="#2f8f6b" opacity=".88" />
            <rect x="21" y="79" width="22" height="11" rx="2" fill="#fff4d6" />
            <path d="M24 66c-1 4-3 6-3 12" fill="none" stroke="#fff" strokeWidth="1.600" opacity=".5" strokeLinecap="round" />
          </svg>
        </button>
      )}
    </>
  );
}
