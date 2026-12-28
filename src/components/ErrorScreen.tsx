"use client";
import { useEffect } from "react";

/** Deutsche Fehlerseite. Sobald der Server wieder antwortet, lädt sie sich selbst neu (wichtig fürs Wanddisplay). */
export function ErrorScreen() {
  useEffect(() => {
    const id = setInterval(() => {
      fetch("/sw.js", { cache: "no-store" }).then((r) => { if (r.ok) window.location.reload(); }).catch(() => {});
    }, 30_000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="errorscreen" role="alert">
      <p className="big" aria-hidden>⚓</p>
      <h1>Das hat gerade nicht geklappt</h1>
      <p>Vielleicht ist Heimathafen kurz nicht erreichbar. Die Seite versucht es von selbst wieder.</p>
      <button type="button" className="btn primary" onClick={() => window.location.reload()}>Neu laden</button>
    </div>
  );
}
