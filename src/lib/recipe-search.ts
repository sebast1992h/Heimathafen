/** Rezeptsuche: die Quellen aus der Antwort der Mistral-Websuche lesen. Ohne Netz, damit testbar. */
export type Source = { url: string; title: string };
export type Found = { url: string; title: string; site: string; image: string | null; ingredients: number; warning: string };

export const MAX_CHECK = 6, MAX_FOUND = 3;
/** Preis je Websuche in USD, Stand Dezember 2026. */
export const SEARCH_USD = 0.03;

export const searchInstructions = [
  "Du suchst für einen Familienplaner Rezepte und benutzt dafür immer die Websuche.",
  "Nenne bis zu sechs einzelne, deutschsprachige Rezeptseiten zum Gericht, mit Quellenangabe. Keine Übersichten, Foren, Videos oder Shops.",
  "Halte die genannte Ernährungsform und die Ausschlüsse ein. Antworte sehr kurz.",
].join("\n");

export const searchInput = (title: string, prefs: string) => `Rezept für „${title.slice(0, 80)}“. Vorlieben: ${prefs.slice(0, 500)}`;

/** Nur Adressen, die die Suche selbst als Quelle nennt (nichts aus dem Fließtext, der kann erfunden sein). */
export function sources(response: unknown): Source[] {
  const out = new Map<string, Source>();
  const outputs = (response as { outputs?: unknown })?.outputs;
  for (const o of Array.isArray(outputs) ? outputs : []) {
    const content = (o as { content?: unknown })?.content;
    for (const c of Array.isArray(content) ? content : []) {
      const x = c as { type?: string; url?: unknown; title?: unknown };
      if (x?.type !== "tool_reference" || typeof x.url !== "string" || !/^https?:\/\//i.test(x.url) || x.url.length > 500) continue;
      if (!out.has(x.url)) out.set(x.url, { url: x.url, title: String(x.title ?? "").slice(0, 160) });
    }
  }
  return [...out.values()].slice(0, MAX_CHECK);
}
