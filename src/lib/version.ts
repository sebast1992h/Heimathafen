// Versionsnummer und Vergleich. Quelle der Nummer ist allein package.json.
import pkg from "../../package.json";

export const VERSION: string = pkg.version;
export const REPO = "sebast1992h/Heimathafen";
export const releaseUrl = (v: string) => `https://github.com/${REPO}/releases/tag/v${v}`;

/** "v1.2.3" oder "1.2.3" → [1, 2, 3], alles andere null. */
export function parseVersion(s: unknown): [number, number, number] | null {
  const m = typeof s === "string" ? /^v?(\d{1,4})\.(\d{1,4})\.(\d{1,4})$/.exec(s) : null;
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

export function isNewer(candidate: string, current: string): boolean {
  const a = parseVersion(candidate), b = parseVersion(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

/** Anzeige: Zwischenstände aus dem Image "edge" tragen zusätzlich das Kürzel des Commits. */
export function versionLabel(env: Record<string, string | undefined> = process.env): string {
  const sha = (env.GIT_SHA ?? "").slice(0, 7);
  return sha && env.RELEASE !== "1" ? `${VERSION}+${sha}` : VERSION;
}
