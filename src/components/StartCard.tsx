"use client";
import Link from "next/link";
import { hideStart } from "@/app/news-actions";
import type { Step } from "@/lib/start";
import { ActionButton } from "./ActionForm";

export function StartCard({ steps }: { steps: Step[] }) {
  return (
    <section className="startcard" aria-label="So geht’s weiter">
      <b>So geht’s weiter</b>
      <ol>
        {steps.map((s) => (
          <li key={s.title} className={s.done ? "done" : ""}>
            <span aria-hidden>{s.done ? "✓" : "○"}</span>
            <span>{s.href && !s.done ? <Link href={s.href}>{s.title}</Link> : s.title} <small>{s.text}</small></span>
          </li>
        ))}
      </ol>
      <Link className="btn small" href="/hilfe">Hilfe öffnen</Link>
      <ActionButton action={hideStart} className="btn small">Ausblenden</ActionButton>
    </section>
  );
}
