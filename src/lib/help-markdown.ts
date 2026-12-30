// Dieselben Hilfetexte für GitHub. Bekommt die Texte übergeben, damit scripts/hilfe.mts ohne Build läuft.
import type { HelpArea, HelpTopic } from "./help-content";

export function helpMarkdown(areas: Record<HelpArea, string>, topics: HelpTopic[]): string {
  const out = ["# Häufige Fragen", "", "[Zurück zur Übersicht](../README.md)", "", "Dieselben Antworten stehen in der App: am Handy oder Computer auf das „?“ oben tippen, dann „Alle Fragen durchsuchen“. Ausführliches steht im [Handbuch](handbuch.md).", "",
    "<!-- Aus src/lib/help-content.ts erzeugt (npm run hilfe). Bitte dort ändern. -->"];
  for (const a of Object.keys(areas) as HelpArea[]) {
    out.push("", `## ${areas[a]}`);
    for (const t of topics.filter((x) => x.area === a)) {
      out.push("", `### ${t.q}`);
      if (t.text) out.push("", t.text);
      if (t.steps) out.push("", ...t.steps.map((s, i) => `${i + 1}. ${s}`));
      if (t.note) out.push("", t.note);
    }
  }
  return `${out.join("\n")}\n`;
}
