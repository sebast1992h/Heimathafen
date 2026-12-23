import crypto from "node:crypto";
import { deleteSetting, getSetting, setSetting } from "./settings";

// Ein Zugangsschlüssel für die Schnittstelle. Gespeichert wird nur seine Prüfsumme.
const sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

export function createApiToken(familyId: number): string {
  const token = `hh_${crypto.randomBytes(32).toString("base64url")}`;
  setSetting("api_token_hash", sha(token));
  setSetting("api_token_family", String(familyId));
  setSetting("api_token_created", String(Date.now()));
  deleteSetting("api_token_used");
  return token;
}
export function revokeApiToken() {
  for (const k of ["api_token_hash", "api_token_family", "api_token_created", "api_token_used"]) deleteSetting(k);
}
export function apiTokenInfo(): { created: number; used: number | null } | null {
  if (!getSetting("api_token_hash")) return null;
  return { created: Number(getSetting("api_token_created")), used: Number(getSetting("api_token_used")) || null };
}
/** Familie zum Schlüssel im Kopf „Authorization: Bearer …“ oder null. */
export function familyForToken(header: string | null): number | null {
  const token = /^Bearer\s+(\S+)$/i.exec(header ?? "")?.[1];
  const hash = getSetting("api_token_hash");
  if (!token || !hash) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sha(token)), Buffer.from(hash))) return null;
  setSetting("api_token_used", String(Date.now()));
  return Number(getSetting("api_token_family"));
}
