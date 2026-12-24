// Hinweis „Neue Version verfügbar“: fragt (nur wenn eingeschaltet) höchstens einmal am Tag das neueste Release bei GitHub ab.
// Übertragen wird nichts außer der Anfrage selbst.
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { families, users } from "@/db/schema";
import { notify } from "./push";
import { deleteSetting, getSetting, setSetting } from "./settings";
import { isNewer, parseVersion, REPO, VERSION } from "./version";

const DAY = 24 * 3_600_000;
export const updateCheckOn = () => getSetting("update_check") === "1";

export function updateInfo() {
  const latest = getSetting("update_latest");
  return {
    on: updateCheckOn(),
    checkedAt: Number(getSetting("update_checked_at")) || null,
    failed: getSetting("update_failed") === "1",
    newer: updateCheckOn() && latest && isNewer(latest, VERSION) ? latest : null,
  };
}

async function fetchLatest(): Promise<string | null> {
  const base = process.env.UPDATE_API_BASE || "https://api.github.com";
  const r = await fetch(`${base}/repos/${REPO}/releases/latest`, {
    headers: { accept: "application/vnd.github+json", "user-agent": "Heimathafen" }, signal: AbortSignal.timeout(10_000), cache: "no-store",
  });
  if (r.status === 404) return null; // noch kein Release
  if (!r.ok) throw new Error(`GitHub antwortet mit ${r.status}`);
  const v = parseVersion(((await r.json()) as { tag_name?: unknown }).tag_name);
  return v ? v.join(".") : null;
}

/** Vom Zeitplan stündlich aufgerufen, von „Jetzt prüfen“ mit `force`. */
export async function checkForUpdate(force = false, now = Date.now()): Promise<void> {
  if (!updateCheckOn()) return;
  if (!force && now - (Number(getSetting("update_checked_at")) || 0) < DAY) return;
  setSetting("update_checked_at", String(now));
  let latest: string | null;
  try { latest = await fetchLatest(); } catch { setSetting("update_failed", "1"); return; }
  deleteSetting("update_failed");
  if (latest) setSetting("update_latest", latest);
  if (!latest || !isNewer(latest, VERSION) || getSetting("update_notified") === latest) return;
  // Je Version nur eine Meldung, an die Eltern
  setSetting("update_notified", latest);
  const db = getDb();
  for (const fam of db.select().from(families).all()) {
    const parents = db.select().from(users).where(and(eq(users.familyId, fam.id), eq(users.active, true))).all().filter((u) => u.email && u.role !== "child");
    await notify(parents.map((u) => ({
      familyId: fam.id, userId: u.id, kind: "update", title: "Neue Version verfügbar", body: `Heimathafen ${latest} ist da (installiert: ${VERSION}).`,
      url: "/verwaltung?tab=version", dedupeKey: `update:${latest}:${u.id}`,
    })));
  }
}
