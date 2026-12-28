/** Einstellungen und Verbrauch für das Erfassen mit KI. Schlüssel liegen verschlüsselt, der Verlauf zeichnet nichts davon auf. */
import { costUsd, isModel, isProvider, MODELS, type Kind, type Model, type Provider, SCHEMAS } from "./ai-core";
import { AiError, ask, type Material } from "./ai-provider";
import { decrypt, encrypt } from "./secret";
import { deleteSetting, getSetting, setSetting } from "./settings";

export const DEFAULT_LIMIT = 5;

export function getAiSettings() {
  const p = getSetting("ai_provider") ?? "";
  const provider: Provider = isProvider(p) ? p : "mistral";
  const has = { mistral: !!getSetting("ai_key_mistral"), claude: !!getSetting("ai_key_claude") };
  const m = getSetting("ai_model_claude") ?? "";
  const claudeModel: Model = isModel(m) && MODELS[m].provider === "claude" ? m : "claude-haiku-5-5";
  const limit = Number(getSetting("ai_limit") ?? DEFAULT_LIMIT);
  return {
    on: getSetting("ai_on") === "1" && has[provider], provider, has, claudeModel,
    eu: getSetting("ai_eu") !== "0", limit: Number.isFinite(limit) && limit >= 0 ? limit : DEFAULT_LIMIT,
  };
}
export type AiSettings = ReturnType<typeof getAiSettings>;
export const modelOf = (s: AiSettings): Model => (s.provider === "claude" ? s.claudeModel : "mistral-small-latest");

export function saveAi(v: { on: boolean; provider: Provider; claudeModel: Model; eu: boolean; limit: number; keys: Partial<Record<Provider, string>>; remove: Provider[] }) {
  for (const p of v.remove) deleteSetting(`ai_key_${p}`);
  for (const [p, k] of Object.entries(v.keys)) if (k) setSetting(`ai_key_${p}`, encrypt(k));
  setSetting("ai_on", v.on ? "1" : "0");
  setSetting("ai_provider", v.provider);
  setSetting("ai_model_claude", v.claudeModel);
  setSetting("ai_eu", v.eu ? "1" : "0");
  setSetting("ai_limit", String(v.limit));
}

const month = () => new Date().toISOString().slice(0, 7);
export function getUsage(): { month: string; count: number; usd: number } {
  try {
    const u = JSON.parse(getSetting("ai_usage") ?? "");
    if (u.month === month()) return { month: u.month, count: Number(u.count) || 0, usd: Number(u.usd) || 0 };
  } catch { /* noch nichts verbraucht */ }
  return { month: month(), count: 0, usd: 0 };
}
function addUsage(usd: number, count: number) {
  const u = getUsage();
  setSetting("ai_usage", JSON.stringify({ month: u.month, count: u.count + count, usd: Math.max(0, u.usd + usd) }));
}

/** Grobe Obergrenze vor dem Aufruf, damit auch gleichzeitige Erfassungen das Limit nicht überlaufen. */
function reserve(model: Model, m: Material, pages: number, eu: boolean) {
  const inTok = 1500 + (m.text ? Math.ceil(m.text.length / 3) : 0) + (m.image ? 6000 : 0) + pages * 4000;
  return costUsd(model, inTok, 2000, pages, eu);
}
export const pdfPages = (pdf: Buffer) => Math.min(100, Math.max(1, pdf.toString("latin1").match(/\/Type\s*\/Page(?![a-zA-Z])/g)?.length ?? Math.ceil(pdf.length / 200_000)));

/** Eine Anfrage beim gewählten Anbieter, mit Monatslimit und Verbrauchszähler. */
export async function runAi(kind: Kind, system: string, material: Material): Promise<{ data: unknown; usd: number }> {
  const s = getAiSettings();
  if (!s.on) throw new AiError("Das Erfassen mit KI ist nicht eingerichtet.");
  const model = modelOf(s), eu = s.eu && s.provider === "mistral", pages = material.pdf ? pdfPages(material.pdf) : 0;
  const hold = reserve(model, material, pages, eu);
  if (getUsage().usd + hold > s.limit) throw new AiError(`Das Monatslimit von ${s.limit.toLocaleString("de-DE")} USD ist erreicht. Du kannst es unter Verwaltung → KI ändern.`);
  let key: string;
  try {
    key = decrypt(getSetting(`ai_key_${s.provider}`) ?? "");
  } catch {
    throw new AiError("Der gespeicherte API-Schlüssel ist nicht lesbar. Bitte unter Verwaltung → KI neu eingeben.");
  }
  addUsage(hold, 1);
  try {
    const a = await ask({ key, model, eu, system, schema: SCHEMAS[kind], material });
    const usd = costUsd(model, a.inTok, a.outTok, pages, eu);
    addUsage(usd - hold, 0);
    return { data: a.data, usd };
  } catch (e) {
    const used = e instanceof AiError ? e.usage : undefined;
    addUsage((used ? costUsd(model, used.inTok, used.outTok, pages, eu) : 0) - hold, used ? 0 : -1);
    throw e;
  }
}
