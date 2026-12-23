"use server";

import { audited } from "@/lib/audit";
import { revalidatePath } from "next/cache";
import { getContext } from "@/lib/auth";
import { parseBackupName, clampKeep } from "@/lib/backup-core";
import { runBackup, stageRestore } from "@/lib/backup";
import { setSetting } from "@/lib/settings";
import type { Result } from "@/lib/types";

const ok = { ok: true } as const;
const fail = (error: string) => ({ error });
const LOCKED = fail("Zum Bearbeiten bitte erst entsperren (Schloss oben rechts).");

/** Nur Eltern, am Display nur entsperrt. */
async function need() {
  const ctx = await getContext();
  return ctx && ctx.canEdit && ctx.user.role !== "child" ? ctx : null;
}

export const saveBackupSettings = audited("saveBackupSettings", async (fd: FormData): Promise<Result> => {
  if (!(await need())) return LOCKED;
  const at = String(fd.get("at") ?? "");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(at)) return fail("Bitte eine Uhrzeit angeben.");
  setSetting("backup_on", fd.get("enabled") === "on" ? "1" : "0");
  setSetting("backup_at", at);
  setSetting("backup_keep", String(clampKeep(fd.get("keep"))));
  revalidatePath("/", "layout");
  return ok;
});

export const backupNow = audited("backupNow", async (): Promise<Result> => {
  if (!(await need())) return LOCKED;
  const r = await runBackup("manual");
  revalidatePath("/", "layout");
  return r.ok ? ok : fail(r.message);
});

/** Bereitet vor, legt vorher eine Sicherheitskopie des jetzigen Stands an und startet die App neu. */
export async function restoreBackup(name: string): Promise<Result> {
  if (!(await need())) return LOCKED;
  if (!parseBackupName(name)) return fail("Ungültiger Dateiname.");
  const staged = await stageRestore(name);
  if (!staged.ok) return fail(staged.message);
  const safety = await runBackup("safety");
  if (!safety.ok) {
    const { rmSync } = await import("node:fs");
    const { join } = await import("node:path");
    const { DATA_DIR } = await import("@/db");
    rmSync(/*turbopackIgnore: true*/ join(DATA_DIR, ".restore-pending"), { recursive: true, force: true });
    return fail("Die Sicherheitskopie des jetzigen Stands ging nicht, deshalb wurde nichts geändert. " + safety.message);
  }
  // Kurz warten, damit diese Antwort noch ankommt; Docker startet den Container neu (restart: unless-stopped).
  setTimeout(() => process.exit(0), 1500);
  return ok;
}
