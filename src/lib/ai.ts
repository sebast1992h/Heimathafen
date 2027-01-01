/** Einstellungen und Verbrauch für das Erfassen mit KI. Schlüssel liegen verschlüsselt, der Verlauf zeichnet nichts davon auf. */
import { costUsd, isProvider, priceKey, type Kind, type Provider, SCHEMAS } from "./ai-core";
import { autoModel, findModel, parseClaude, parseMistral, type ModelInfo } from "./ai-models";
import { AiError, ask, listModels, webSearch, type Material } from "./ai-provider";
import { SEARCH_USD } from "./recipe-search";
import { decrypt, encrypt } from "./secret";
import { deleteSetting, getSetting, setSetting } from "./settings";

export const DEFAULT_LIMIT = 5;

export function getAiSettings() {
  const p = getSetting("ai_provider") ?? "";
  const provider: Provider = isProvider(p) ? p : "mistral";
  const has = { mistral: !!getSetting("ai_key_mistral"), claude: !!getSetting("ai_key_claude") };
  // Früher wurde das Claude-Modell immer gespeichert; nur eine bewusste Wahl von Sonnet bleibt bestehen.
  const old = getSetting("ai_model_claude");
  const pick = { mistral: getSetting("ai_pick_mistral") ?? "", claude: getSetting("ai_pick_claude") ?? (old === "claude-sonnet-5-6" ? old : "") };
  const models = { mistral: getModelList("mistral"), claude: getModelList("claude") };
  const limit = Number(getSetting("ai_limit") ?? DEFAULT_LIMIT);
  return {
    on: getSetting("ai_on") === "1" && has[provider], provider, has, pick, models,
    eu: getSetting("ai_eu") !== "0", websearch: getSetting("ai_websearch") === "1", limit: Number.isFinite(limit) && limit >= 0 ? limit : DEFAULT_LIMIT,
  };
}
export type AiSettings = ReturnType<typeof getAiSettings>;

export function getModelList(p: Provider): { at: number; list: ModelInfo[] } {
  try {
    const j = JSON.parse(getSetting(`ai_models_${p}`) ?? "");
    if (Array.isArray(j.list)) return { at: Number(j.at) || 0, list: j.list };
  } catch { /* noch nie abgefragt */ }
  return { at: 0, list: [] };
}

const readKey = (p: Provider) => {
  try {
    return decrypt(getSetting(`ai_key_${p}`) ?? "");
  } catch {
    throw new AiError("Der gespeicherte API-Schlüssel ist nicht lesbar. Bitte unter Verwaltung → KI neu eingeben.");
  }
};

/** Fragt beim Anbieter nach, welche Modelle es gibt. Schlägt das fehl, bleibt die alte Liste. */
export async function refreshModels(p: Provider): Promise<number> {
  const raw = await listModels(p, readKey(p), getAiSettings().eu);
  const list = p === "claude" ? parseClaude(raw) : parseMistral(raw);
  if (!list.length) throw new AiError("Der Anbieter hat kein passendes Modell gemeldet.");
  setSetting(`ai_models_${p}`, JSON.stringify({ at: Date.now(), list }));
  return list.length;
}

/** Das Modell, das beim gewählten Anbieter benutzt wird. `missing`: fest gewählt, aber nicht mehr angeboten. */
export function modelOf(s: AiSettings) {
  const { list } = s.models[s.provider], picked = s.pick[s.provider];
  const id = picked || autoModel(s.provider, list), found = findModel(list, id);
  const price = found?.price ?? priceKey(id);
  return { id, auto: !picked, missing: !!picked && list.length > 0 && !found, price, label: found?.label ?? id };
}

export function saveAi(v: { on: boolean; provider: Provider; pick: Record<Provider, string>; eu: boolean; websearch: boolean; limit: number; keys: Partial<Record<Provider, string>>; remove: Provider[] }) {
  for (const p of v.remove) for (const k of [`ai_key_${p}`, `ai_models_${p}`]) deleteSetting(k);
  for (const [p, k] of Object.entries(v.keys)) if (k) setSetting(`ai_key_${p}`, encrypt(k));
  deleteSetting("ai_model_claude"); // abgelöst durch ai_pick_*
  setSetting("ai_on", v.on ? "1" : "0");
  setSetting("ai_provider", v.provider);
  for (const p of ["mistral", "claude"] as const) setSetting(`ai_pick_${p}`, v.pick[p]);
  setSetting("ai_eu", v.eu ? "1" : "0");
  setSetting("ai_websearch", v.websearch ? "1" : "0");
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
function reserve(model: string, m: Material, pages: number, eu: boolean) {
  const inTok = 1500 + (m.text ? Math.ceil(m.text.length / 3) : 0) + (m.image ? 6000 : 0) + pages * 4000;
  return costUsd(model, inTok, 2000, pages, eu);
}
export const pdfPages = (pdf: Buffer) => Math.min(100, Math.max(1, pdf.toString("latin1").match(/\/Type\s*\/Page(?![a-zA-Z])/g)?.length ?? Math.ceil(pdf.length / 200_000)));

export const runAi = (kind: Kind, system: string, material: Material) => runSchema(SCHEMAS[kind], system, material);

/** Darf im Web gesucht werden? Nur mit Mistral und eigener Zustimmung. */
export const canSearch = (s: AiSettings = getAiSettings()) => s.on && s.provider === "mistral" && s.websearch;

/** Eine Websuche, mit demselben Monatslimit und Zähler. */
export async function runSearch(instructions: string, input: string): Promise<unknown> {
  const s = getAiSettings();
  if (!canSearch(s)) throw new AiError("Die Rezeptsuche ist nicht eingeschaltet.");
  const m = modelOf(s);
  if (m.missing) throw new AiError(`Das gewählte Modell „${m.label}“ gibt es nicht mehr. Bitte unter Verwaltung → KI ein anderes wählen.`);
  const priced = m.price ?? m.id, hold = SEARCH_USD + costUsd(priced, 15_000, 1000);
  if (getUsage().usd + hold > s.limit) throw new AiError(`Das Monatslimit von ${s.limit.toLocaleString("de-DE")} USD ist erreicht. Du kannst es unter Verwaltung → KI ändern.`);
  const key = readKey(s.provider);
  addUsage(hold, 1);
  try {
    const a = await webSearch(key, m.id, instructions, input);
    addUsage(SEARCH_USD + costUsd(priced, a.inTok, a.outTok) - hold, 0);
    return a.raw;
  } catch (e) {
    addUsage(-hold, -1);
    throw e;
  }
}

/** Eine Anfrage beim gewählten Anbieter, mit Monatslimit und Verbrauchszähler. */
export async function runSchema(schema: Record<string, unknown>, system: string, material: Material): Promise<{ data: unknown; usd: number }> {
  let s = getAiSettings();
  if (!s.on) throw new AiError("Die KI ist nicht eingerichtet.");
  // Höchstens einmal am Tag nachsehen, ob sich die Modelle geändert haben
  if (Date.now() - s.models[s.provider].at > 86_400_000) {
    await refreshModels(s.provider).catch(() => {});
    s = getAiSettings();
  }
  const m = modelOf(s);
  if (m.missing) throw new AiError(`Das gewählte Modell „${m.label}“ gibt es nicht mehr. Bitte unter Verwaltung → KI ein anderes wählen.`);
  const eu = s.eu && s.provider === "mistral", pages = material.pdf ? pdfPages(material.pdf) : 0;
  const priced = m.price ?? m.id;
  const hold = reserve(priced, material, pages, eu);
  if (getUsage().usd + hold > s.limit) throw new AiError(`Das Monatslimit von ${s.limit.toLocaleString("de-DE")} USD ist erreicht. Du kannst es unter Verwaltung → KI ändern.`);
  const key = readKey(s.provider);
  addUsage(hold, 1);
  try {
    const a = await ask({ provider: s.provider, key, model: m.id, eu, system, schema, material });
    const usd = costUsd(priced, a.inTok, a.outTok, pages, eu);
    addUsage(usd - hold, 0);
    return { data: a.data, usd };
  } catch (e) {
    const used = e instanceof AiError ? e.usage : undefined;
    addUsage((used ? costUsd(priced, used.inTok, used.outTok, pages, eu) : 0) - hold, used ? 0 : -1);
    throw e;
  }
}
