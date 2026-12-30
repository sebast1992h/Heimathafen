import Link from "next/link";
import type { ReactNode } from "react";

/** Leere Seite, die sich erklärt: wozu das gut ist, womit es losgeht und wo mehr steht. */
export function EmptyState({ emoji, title, text, help, className = "", children }: { emoji: string; title: string; text: ReactNode; help?: string; className?: string; children?: ReactNode }) {
  return (
    <section className={`emptystate ${className}`}>
      <span className="esemoji" aria-hidden>{emoji}</span>
      <h2>{title}</h2>
      <p>{text}</p>
      {children && <div className="esactions">{children}</div>}
      {help && <Link className="eshelp" href={`/hilfe?t=${help}`}>Mehr dazu</Link>}
    </section>
  );
}
