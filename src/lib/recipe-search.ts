/** Rezeptsuche: die Quellen aus der Antwort der Mistral-Websuche lesen. Ohne Netz, damit testbar. */
export type Source = { url: string; title: string };
export type Found = { url: string; title: string; site: string; image: string | null; ingredients: number; warning: string };

export const MAX_CHECK = 10, MAX_FOUND = 3;
/** Preis je Websuche in USD, Stand Dezember 2026. */
export const SEARCH_USD = 0.03;

export const searchInstructions = [
  "Du suchst für einen Familienplaner Rezepte und benutzt dafür immer die Websuche.",
  "Nenne bis zu sechs einzelne, deutschsprachige Rezeptseiten zum Gericht. Keine Übersichten, Foren, Videos oder Shops.",
  "Antworte nur mit einer Liste: je Zeile die vollständige Adresse (https://…) genau so, wie die Suche sie geliefert hat.",
  "Halte die genannte Ernährungsform und die Ausschlüsse ein.",
].join("\n");

export const searchInput = (title: string, prefs: string) => `Rezept für „${title.slice(0, 80)}“. Vorlieben: ${prefs.slice(0, 500)}`;

/**
 * Adressen aus der Antwort: zuerst die Quellenverweise, dann die im Text genannten. Mistral liefert nicht immer Verweise.
 * Erfundene Adressen fallen später weg, weil jede Seite abgerufen wird und Zutaten nennen muss.
 */
export function sources(response: unknown): Source[] {
  const refs: Source[] = [], written: Source[] = [];
  const outputs = (response as { outputs?: unknown })?.outputs;
  for (const o of Array.isArray(outputs) ? outputs : []) {
    const e = o as { type?: string; content?: unknown };
    if (e?.type === "tool.execution") continue;
    const text: string[] = [];
    for (const c of Array.isArray(e?.content) ? e.content : [e?.content]) {
      if (typeof c === "string") text.push(c);
      else {
        const x = c as { type?: string; text?: unknown; url?: unknown; title?: unknown } | null;
        if (x?.type === "text" && typeof x.text === "string") text.push(x.text);
        if (x?.type === "tool_reference" && typeof x.url === "string") refs.push({ url: x.url, title: String(x.title ?? "").slice(0, 160) });
      }
    }
    // Satzzeichen und Markdown-Klammern am Ende gehören nicht zur Adresse
    for (const url of text.join("").match(/https?:\/\/[^\s<>()[\]"'`*]+/gi) ?? []) written.push({ url: url.replace(/[.,;:!?…“”]+$/, ""), title: "" });
  }
  const out = new Map<string, Source>();
  for (const s of [...refs, ...written]) if (/^https?:\/\//i.test(s.url) && s.url.length <= 500 && !out.has(s.url)) out.set(s.url, s);
  return [...out.values()].slice(0, MAX_CHECK);
}
