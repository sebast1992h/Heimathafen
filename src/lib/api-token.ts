import crypto from "node:crypto";
import { deleteSetting, getSetting, setSetting } from "./settings";

// Ein Zugangsschlüssel für die Schnittstelle. Gespeichert wird nur seine Prüfsumme.
const sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

export function createApiToken(familyId: number): string {
  const token = `hh_${crypto.randomBytes(32).toString("base64url")}`;
  setSetting("api_token_hash", sha(token));
  setSetting("api_token_family", String(familyId));
  setSetting("api_token_read", "1"); // ältere Schlüssel durften nur Aufgaben anlegen und bleiben dabei
  setSetting("api_token_check", "1");
  setSetting("api_token_display", "1");
  setSetting("api_token_created", String(Date.now()));
  deleteSetting("api_token_used");
  return token;
}
export function revokeApiToken() {
  for (const k of ["api_token_hash", "api_token_family", "api_token_created", "api_token_used", "api_token_read", "api_token_check", "api_token_display"]) deleteSetting(k);
}
export function apiTokenInfo(): { created: number; used: number | null; read: boolean; check: boolean; display: boolean } | null {
  if (!getSetting("api_token_hash")) return null;
  return { created: Number(getSetting("api_token_created")), used: Number(getSetting("api_token_used")) || null, read: tokenCanRead(), check: tokenCanCheck(), display: tokenCanDisplay() };
}
export const tokenCanRead = () => getSetting("api_token_read") === "1";
export const tokenCanCheck = () => getSetting("api_token_check") === "1";
export const tokenCanDisplay = () => getSetting("api_token_display") === "1";
/** Familie zum Schlüssel im Kopf „Authorization: Bearer …“ oder null. */
export function familyForToken(header: string | null): number | null {
  const token = /^Bearer\s+(\S+)$/i.exec(header ?? "")?.[1];
  const hash = getSetting("api_token_hash");
  if (!token || !hash) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sha(token)), Buffer.from(hash))) return null;
  // Nur gelegentlich schreiben: jede Änderung lädt alle offenen Geräte neu, und Home Assistant fragt minütlich.
  if (Date.now() - Number(getSetting("api_token_used")) > 10 * 60_000) setSetting("api_token_used", String(Date.now()));
  return Number(getSetting("api_token_family"));
}
