/** Welche Modelle es bei den Anbietern gibt: Antworten lesen, passende filtern, „Automatisch“ bestimmen. Ohne Datenbank und Netz. */
import { MODELS, priceKey, type Provider } from "./ai-core";

/** `price`: Eintrag der Preistabelle, leer = Preis unbekannt */
export type ModelInfo = { id: string; label: string; price: string | null; aliases: string[]; deprecated: boolean; created: number; line: string };
export const FALLBACK: Record<Provider, string> = { mistral: "mistral-small-latest", claude: "claude-haiku-5-5" };

/* eslint-disable @typescript-eslint/no-explicit-any */
const rows = (j: any): any[] => (Array.isArray(j) ? j : Array.isArray(j?.data) ? j.data : []).filter((m: any) => typeof m?.id === "string" && /^[\w.:-]{2,100}$/.test(m.id));
const info = (id: string, aliases: string[], name: unknown, rest: Pick<ModelInfo, "deprecated" | "created" | "line">): ModelInfo => {
  const price = priceKey(id, aliases);
  return { id, aliases, price, label: price ? MODELS[price].label : String(name || id).slice(0, 80), ...rest };
};

/** Nur Modelle, die Bilder und PDFs lesen und im festen Format antworten können. */
export function parseClaude(j: unknown): ModelInfo[] {
  const can = (m: any) => ["image_input", "pdf_input", "structured_outputs"].every((c) => m.capabilities?.[c]?.supported !== false);
  return rows(j).filter((m) => m.lifecycle !== "retired" && can(m))
    .map((m) => info(m.id, [], m.display_name, { deprecated: m.lifecycle === "deprecated", created: Date.parse(m.created_at) || 0, line: String(m.line ?? "") }))
    .sort((a, b) => b.created - a.created);
}

/** Mistral führt jedes Modell auch unter seinen Zweitnamen auf; jedes erscheint nur einmal, bevorzugt als „-latest“. */
export function parseMistral(j: unknown): ModelInfo[] {
  const fit = rows(j).filter((m) => m.capabilities?.completion_chat && m.capabilities?.vision && !m.archived && m.type !== "fine-tuned");
  fit.sort((a, b) => Number(b.id.endsWith("-latest")) - Number(a.id.endsWith("-latest")) || a.id.localeCompare(b.id));
  const seen = new Set<string>(), out: ModelInfo[] = [];
  for (const m of fit) {
    if (seen.has(m.id)) continue;
    const aliases = (Array.isArray(m.aliases) ? m.aliases : []).filter((a: unknown): a is string => typeof a === "string");
    for (const x of [m.id, ...aliases]) seen.add(x);
    out.push(info(m.id, aliases, m.id, { deprecated: !!m.deprecation, created: Number(m.created) || 0, line: "" }));
  }
  return out;
}

export const findModel = (list: ModelInfo[], id: string) => list.find((m) => m.id === id || m.aliases.includes(id));

/** Immer ein günstiges Modell: bei Mistral das aktuelle Small, bei Claude das neueste Haiku. */
export function autoModel(provider: Provider, list: ModelInfo[]): string {
  if (provider === "mistral") {
    if (!list.length || findModel(list, FALLBACK.mistral)) return FALLBACK.mistral;
    return list.filter((m) => m.id.startsWith("mistral-small") && !m.deprecated).sort((a, b) => b.created - a.created)[0]?.id ?? FALLBACK.mistral;
  }
  const haiku = list.filter((m) => (m.line === "haiku" || m.id.includes("haiku")) && !m.deprecated).sort((a, b) => b.created - a.created);
  return haiku[0]?.id ?? FALLBACK.claude;
}
