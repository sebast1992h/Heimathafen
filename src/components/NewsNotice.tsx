"use client";
import Link from "next/link";
import { useEffect } from "react";
import { dismissNews } from "@/app/news-actions";
import { useSafeTransition } from "@/lib/use-safe-transition";

type Notice = { kind: "update"; version: string } | { kind: "news"; titles: string[] };

/** Eine Zeile über dem Inhalt, nur für Eltern am eigenen Gerät. */
export function NewsNotice({ notice }: { notice: Notice }) {
  const [busy, start] = useSafeTransition();
  const close = () => start(async () => { await dismissNews(notice.kind === "update" ? notice.version : undefined); });
  return (
    <div className="problem news" role="status">
      <span aria-hidden>{notice.kind === "update" ? "🎉" : "📣"}</span>
      <span>{notice.kind === "update" ? <><b>Neue Version {notice.version}</b> ist verfügbar.</> : <><b>Neu in Heimathafen:</b> {notice.titles.join(", ")}</>}</span>
      <Link href="/verwaltung?tab=version" className="newslink">Ansehen</Link>
      <button type="button" className="newsclose" onClick={close} disabled={busy} aria-label="Hinweis schließen">✕</button>
    </div>
  );
}

/** Wer die Neuigkeiten öffnet, hat sie gesehen. */
export function MarkNewsSeen() {
  useEffect(() => { dismissNews(); }, []);
  return null;
}
