// Suchen und Zuordnen für die Hilfe. Ohne Datenbank, damit testbar und im Browser nutzbar.
import { HELP_PAGES, HELP_TOPICS, type HelpPage, type HelpTopic } from "./help-content";

/** Hilfe zur aktuellen Seite: genauester Pfad zuerst, Unterseiten erben (z. B. /tiere/3 → /tiere). */
export function pageHelp(path: string, tab?: string | null): HelpPage | undefined {
  if (path.startsWith("/verwaltung")) return HELP_PAGES.find((p) => p.path === `/verwaltung?tab=${tab}`) ?? HELP_PAGES.find((p) => p.path === "/verwaltung?tab=profile");
  return HELP_PAGES.filter((p) => path === p.path || path.startsWith(`${p.path}/`)).sort((a, b) => b.path.length - a.path.length)[0];
}

export const topicById = (id: string | null | undefined) => HELP_TOPICS.find((t) => t.id === id);
/** Kinder sehen nur Fragen, die es in ihrer Sprache gibt. */
export const topicsFor = (kid: boolean) => (kid ? HELP_TOPICS.filter((t) => t.kid) : HELP_TOPICS);

// „Ausflüge“ soll „Ausflug“ finden und „mull“ auch „Müll“
const fold = (s: string) => s.toLowerCase().replace(/ä/g, "a").replace(/ö/g, "o").replace(/ü/g, "u").replace(/ß/g, "ss").replace(/ae/g, "a").replace(/oe/g, "o").replace(/ue/g, "u").replace(/[^a-z0-9]+/g, " ").trim();
const STOP = new Set(["wie", "was", "wo", "der", "die", "das", "den", "ein", "eine", "einen", "ich", "wir", "ist", "und", "im", "in", "zu", "fur", "mit", "auf", "kann", "man", "mache", "machen", "nicht", "geht", "es", "bei", "vom", "von"].map(fold));
const stem = (w: string) => (w.length > 5 ? w.replace(/(en|er|es|e|n|s)$/, "") : w);

/** Alle Wörter müssen vorkommen; Treffer in der Frage zählen mehr als in Suchwörtern, die mehr als im Text. */
export function searchHelp(query: string, kid = false): HelpTopic[] {
  const all = fold(query).split(" ").filter(Boolean), words = all.filter((w) => !STOP.has(w)).map(stem);
  if (!all.length) return [];
  const need = words.length ? words : all;
  return topicsFor(kid)
    .map((t) => {
      const q = fold(t.q), w = fold(t.words ?? ""), text = fold([t.text, ...(t.steps ?? []), t.note, t.kid].filter(Boolean).join(" "));
      let score = 0;
      for (const n of need) {
        const hit = q.includes(n) ? 6 : (` ${w}`).includes(` ${n}`) ? 4 : w.includes(n) ? 3 : text.includes(n) ? 1 : 0;
        if (!hit) return { t, score: 0 };
        score += hit;
      }
      return { t, score };
    })
    .filter((r) => r.score > 0).sort((a, b) => b.score - a.score).map((r) => r.t);
}
