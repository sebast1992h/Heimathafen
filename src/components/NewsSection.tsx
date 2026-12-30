import Link from "next/link";
import { NEWS, type NewsRelease } from "@/lib/news";
import { MarkNewsSeen } from "./NewsNotice";

const Items = ({ r }: { r: NewsRelease }) => (
  <div className="list">
    {r.items.map((x) => (
      <div className="row-item newsitem" key={x.title}>
        <span className="newsemoji" aria-hidden>{x.emoji}</span>
        <div>
          <b>{x.title}</b>
          <p className="hint">{x.text}{x.href && <> <Link href={x.href}>{x.link}</Link></>}</p>
        </div>
      </div>
    ))}
  </div>
);

export function NewsSection() {
  const [latest, ...older] = NEWS;
  return (
    <>
      <MarkNewsSeen />
      <p className="hint">Fragen zu einer Funktion? Am Handy und am Computer hilft auf jeder Seite das „?“ oben. <Link href="/hilfe">Alle Fragen durchsuchen</Link></p>
      <h2 className="h3">Neu in Version {latest.version}</h2>
      <Items r={latest} />
      {older.map((r) => (
        <details key={r.version} className="newsold">
          <summary>Version {r.version} vom {r.date}</summary>
          <Items r={r} />
        </details>
      ))}
    </>
  );
}
