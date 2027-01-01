/** Der öffentliche Artikelkatalog von Bring!, einmal pro Woche geholt und lokal gemerkt. Fehlt er, bleiben Namen, wie sie sind. */
import { getSetting, setSetting } from "./settings";
import type { Catalog } from "./item-names";

const URL_DE = "https://web.getbring.com/locale/articles.de-DE.json";
const WEEK = 7 * 86_400_000, RETRY = 3_600_000;
const gs = globalThis as unknown as { __hhCatalogTry?: number };

function stored(): { at: number; map: Catalog } {
  try {
    const j = JSON.parse(getSetting("bring_catalog") ?? "");
    if (j && typeof j.map === "object") return { at: Number(j.at) || 0, map: j.map };
  } catch { /* noch nie geholt */ }
  return { at: 0, map: {} };
}
export const bringCatalog = (): Catalog => stored().map;

export async function refreshCatalog(): Promise<void> {
  // In Tests mit nachgebautem Bring! nie ins Internet
  const url = process.env.BRING_CATALOG_URL ?? (process.env.BRING_API_URL ? "" : URL_DE);
  if (!url || Date.now() - stored().at < WEEK || Date.now() - (gs.__hhCatalogTry ?? 0) < RETRY) return;
  gs.__hhCatalogTry = Date.now();
  try {
    const r = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(10_000) });
    if (!r.ok) return;
    const j = (await r.json()) as Record<string, unknown>;
    const map = Object.fromEntries(Object.entries(j ?? {}).filter((e): e is [string, string] => typeof e[1] === "string" && e[0].length <= 80 && e[1].length <= 80).slice(0, 3000));
    if (Object.keys(map).length) setSetting("bring_catalog", JSON.stringify({ at: Date.now(), map }));
  } catch { /* nächstes Mal */ }
}
