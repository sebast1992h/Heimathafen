// Gibt den Abschnitt einer Version aus CHANGELOG.md aus (Text des GitHub-Releases). Ohne Abschnitt: Fehler.
import fs from "node:fs";
import { pathToFileURL } from "node:url";

export function releaseNotes(changelog, version) {
  const lines = changelog.split(/\r?\n/);
  const start = lines.findIndex((l) => l === `## ${version}` || l.startsWith(`## ${version} `));
  if (start < 0) return null;
  const end = lines.findIndex((l, i) => i > start && l.startsWith("## "));
  return lines.slice(start + 1, end < 0 ? undefined : end).join("\n").trim() || null;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const notes = releaseNotes(fs.readFileSync("CHANGELOG.md", "utf8"), process.argv[2]);
  if (!notes) { console.error(`In CHANGELOG.md fehlt der Abschnitt „## ${process.argv[2]}“.`); process.exit(1); }
  console.log(notes);
}
