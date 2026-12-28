"use client";
import { useState } from "react";
import { useSafeTransition } from "@/lib/use-safe-transition";
import { useRouter } from "next/navigation";
import { ModalShell } from "./Modal";
import { markNotificationsRead } from "@/app/actions";

export type BellItem = { id: number; title: string; body: string; url: string; kind: string; at: number; read: boolean };

const ICON: Record<string, string> = { trip: "🧳", event: "📅", chore: "✅", approval: "🙋", approved: "🎉", redemption: "💎", test: "🔔", pet: "🐾" };

function ago(ms: number): string {
  const m = Math.round((Date.now() - ms) / 60_000);
  if (m < 1) return "gerade eben";
  if (m < 60) return `vor ${m} Min`;
  const h = Math.round(m / 60);
  if (h < 24) return `vor ${h} Std`;
  return `vor ${Math.round(h / 24)} Tg`;
}

/** Glocke in der Kopfzeile: ungelesene Meldungen, auch ohne Push (z. B. am Wanddisplay). */
export function NotifyBell({ items, unread }: { items: BellItem[]; unread: number }) {
  const [open, setOpen] = useState(false);
  const [, start] = useSafeTransition();
  const router = useRouter();
  const go = (n: BellItem) => start(async () => {
    if (!n.read) await markNotificationsRead([n.id]);
    setOpen(false);
    router.push(n.url);
  });
  return (
    <>
      <button type="button" className="iconbtn bell" onClick={() => setOpen(true)} aria-label={unread ? `${unread} neue Meldungen` : "Meldungen"}>
        🔔{unread > 0 && <i className="bellcnt">{unread > 9 ? "9+" : unread}</i>}
      </button>
      {open && (
        <ModalShell title="Meldungen" onClose={() => setOpen(false)}>
          {items.length === 0 && <p className="hint">Noch keine Meldungen. Erinnerungen an Termine und Aufgaben erscheinen hier.</p>}
          <div className="notes">
            {items.map((n) => (
              <button type="button" key={n.id} className={`note${n.read ? "" : " unread"}`} onClick={() => go(n)}>
                <span className="ni">{ICON[n.kind] ?? "🔔"}</span>
                <span className="nt"><b>{n.title}</b><small>{n.body}</small></span>
                <small className="nw">{ago(n.at)}</small>
              </button>
            ))}
          </div>
          {unread > 0 && (
            <div className="actions"><button type="button" className="btn" onClick={() => start(async () => { await markNotificationsRead(); })}>Alle als gelesen markieren</button></div>
          )}
        </ModalShell>
      )}
    </>
  );
}
