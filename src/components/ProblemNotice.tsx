import Link from "next/link";
import type { Problem } from "@/lib/health";

/** Eine Zeile über dem Inhalt, nur für Eltern mit Bearbeiten-Rechten. */
export function ProblemNotice({ problems }: { problems: Problem[] }) {
  if (!problems.length) return null;
  const names = [...new Set(problems.map((p) => p.name))];
  return (
    <Link href={`/verwaltung?tab=${problems[0].tab}`} className="problem" role="status">
      <span aria-hidden>⚠️</span>
      <span>
        {names.length === 1
          ? <><b>{names[0]}:</b> {problems[0].text}</>
          : <><b>{names.slice(0, -1).join(", ")} und {names.at(-1)}</b> funktionieren gerade nicht.</>}
      </span>
      <span className="more">Ansehen</span>
    </Link>
  );
}
