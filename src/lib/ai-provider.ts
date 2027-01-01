/** Die Aufrufe bei den Anbietern. Feste Adressen; AI_API_BASE nur für Tests. */
import { UserError } from "./errors";
import type { Provider } from "./ai-core";

export type Material = { text?: string; image?: Buffer; pdf?: Buffer };
export type Answer = { data: unknown; inTok: number; outTok: number };
export class AiError extends UserError {
  constructor(message: string, public usage?: { inTok: number; outTok: number }) { super(message); }
}
type Req = { provider: Provider; key: string; model: string; eu: boolean; system: string; schema: Record<string, unknown>; material: Material };

const MAX_OUT = 8000, TIMEOUT = 90_000;
const base = (real: string) => process.env.AI_API_BASE || real;

async function post(url: string, headers: Record<string, string>, body: unknown): Promise<any> { // eslint-disable-line @typescript-eslint/no-explicit-any
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", redirect: "error", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(TIMEOUT) });
  } catch {
    throw new AiError("Der Anbieter ist nicht erreichbar oder antwortet zu langsam. Bitte später noch einmal versuchen.");
  }
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) throw new AiError("Der Anbieter lehnt den API-Schlüssel ab.");
    if (res.status === 404) throw new AiError("Das gewählte Modell ist beim Anbieter nicht verfügbar. Bitte unter Verwaltung → KI ein anderes wählen.");
    if (res.status === 429) throw new AiError("Zu viele Anfragen oder kein Guthaben beim Anbieter. Bitte später noch einmal versuchen.");
    // Nur die kurze Fehlermeldung weiterreichen, nie den Inhalt der Anfrage
    const j = await res.json().catch(() => null) as { error?: { message?: string }; message?: unknown } | null;
    const msg = String(j?.error?.message ?? (typeof j?.message === "string" ? j.message : "")).slice(0, 200);
    if (res.status === 400 && /invalid model|model\b.*(not found|does not exist|deprecated|retired)/i.test(msg)) throw new AiError("Das gewählte Modell ist beim Anbieter nicht verfügbar. Bitte unter Verwaltung → KI ein anderes wählen.");
    throw new AiError(`Der Anbieter meldet Fehler ${res.status}${msg ? `: ${msg}` : "."}`);
  }
  return res.json().catch(() => { throw new AiError("Die Antwort des Anbieters ist unlesbar."); });
}

function parse(raw: string, cut: boolean, inTok: number, outTok: number): Answer {
  const usage = { inTok, outTok };
  if (cut) throw new AiError("Das Dokument ist zu umfangreich. Bitte in kleineren Teilen erfassen.", usage);
  try {
    return { data: JSON.parse(raw), ...usage };
  } catch {
    throw new AiError("Die Antwort des Anbieters ist unlesbar. Bitte noch einmal versuchen.", usage);
  }
}

async function claude({ key, model, system, schema, material }: Req): Promise<Answer> {
  const content: unknown[] = [];
  if (material.image) content.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: material.image.toString("base64") } });
  if (material.pdf) content.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: material.pdf.toString("base64") } });
  content.push({ type: "text", text: material.text ? `Material:\n${material.text}` : "Lies das Material aus." });
  const j = await post(`${base("https://api.anthropic.com")}/v1/messages`, { "x-api-key": key, "anthropic-version": "2026-10-21" }, {
    model, max_tokens: MAX_OUT, system, messages: [{ role: "user", content }],
    output_config: { format: { type: "json_schema", schema } },
  });
  const inTok = Number(j?.usage?.input_tokens) || 0, outTok = Number(j?.usage?.output_tokens) || 0;
  if (j?.stop_reason === "refusal") throw new AiError("Der Anbieter hat die Auswertung abgelehnt.", { inTok, outTok });
  const out = (Array.isArray(j?.content) ? j.content : []).filter((c: { type?: string }) => c.type === "text").map((c: { text?: string }) => c.text ?? "").join("");
  return parse(out, j?.stop_reason === "max_tokens", inTok, outTok);
}

async function mistral({ key, model, eu, system, schema, material }: Req): Promise<Answer> {
  const content: unknown[] = [{ type: "text", text: material.text ? `Material:\n${material.text}` : "Lies das Material aus." }];
  if (material.image) content.push({ type: "image_url", image_url: `data:image/jpeg;base64,${material.image.toString("base64")}` });
  if (material.pdf) content.push({ type: "document_url", document_url: `data:application/pdf;base64,${material.pdf.toString("base64")}` });
  const j = await post(`${base(eu ? "https://api.eu.mistral.ai" : "https://api.mistral.ai")}/v1/chat/completions`, { authorization: `Bearer ${key}` }, {
    model, max_tokens: MAX_OUT, messages: [{ role: "system", content: system }, { role: "user", content }],
    response_format: { type: "json_schema", json_schema: { name: "erfassen", schema, strict: true } },
  });
  const choice = j?.choices?.[0], c = choice?.message?.content;
  const out = typeof c === "string" ? c : Array.isArray(c) ? c.filter((x: { type?: string }) => x.type === "text").map((x: { text?: string }) => x.text ?? "").join("") : "";
  return parse(out, choice?.finish_reason === "length", Number(j?.usage?.prompt_tokens) || 0, Number(j?.usage?.completion_tokens) || 0);
}

export const ask = (req: Req): Promise<Answer> => (req.provider === "claude" ? claude(req) : mistral(req));

/**
 * Websuche bei Mistral. Läuft über die Conversations-Schnittstelle, die es nur am allgemeinen
 * Endpunkt gibt, nicht am EU-Endpunkt. `store: false`: das Gespräch wird nicht beim Anbieter abgelegt.
 */
export async function webSearch(key: string, model: string, instructions: string, input: string): Promise<{ raw: unknown; inTok: number; outTok: number }> {
  const j = await post(`${base("https://api.mistral.ai")}/v1/conversations`, { authorization: `Bearer ${key}` }, {
    model, inputs: input, instructions, tools: [{ type: "web_search" }], store: false, stream: false,
  });
  const u = j?.usage ?? {};
  return { raw: j, inTok: (Number(u.prompt_tokens) || 0) + (Number(u.connector_tokens) || 0), outTok: Number(u.completion_tokens) || 0 };
}

/** Die Modell-Liste des Anbieters. Schickt nur den Schlüssel, keine Inhalte. */
export async function listModels(provider: Provider, key: string, eu: boolean): Promise<unknown> {
  const url = provider === "claude" ? `${base("https://api.anthropic.com")}/v1/models?limit=1000` : `${base(eu ? "https://api.eu.mistral.ai" : "https://api.mistral.ai")}/v1/models`;
  const headers: Record<string, string> = provider === "claude" ? { "x-api-key": key, "anthropic-version": "2026-10-21" } : { authorization: `Bearer ${key}` };
  let res: Response;
  try {
    res = await fetch(url, { redirect: "error", headers, signal: AbortSignal.timeout(15_000) });
  } catch {
    throw new AiError("Der Anbieter ist nicht erreichbar oder antwortet zu langsam. Bitte später noch einmal versuchen.");
  }
  if (res.status === 401 || res.status === 403) throw new AiError("Der Anbieter lehnt den API-Schlüssel ab.");
  if (!res.ok) throw new AiError(`Die Modell-Liste ist gerade nicht abrufbar (Fehler ${res.status}).`);
  return res.json().catch(() => { throw new AiError("Die Modell-Liste ist unlesbar."); });
}
