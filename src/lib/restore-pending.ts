import fs from "node:fs";
import path from "node:path";

/** Alles, was bei Sicherung und Wiederherstellung NICHT mitgenommen bzw. überschrieben wird. */
export const SKIP = (n: string) => n.startsWith(".backup-tmp") || n === ".restore-pending" || n === ".restore-old" || n === "frame-cache" || n === "lost+found";

/**
 * Wird beim Start vor dem Öffnen der Datenbank aufgerufen: liegt ein vorbereiteter Stand in
 * `.restore-pending`, ersetzt er die aktuellen Daten. Der bisherige Stand wandert nach `.restore-old`.
 */
export function applyPendingRestore(dataDir: string): boolean {
  const pending = path.join(dataDir, ".restore-pending");
  if (!fs.existsSync(/*turbopackIgnore: true*/ path.join(pending, "heimathafen.db"))) return false;
  const old = path.join(dataDir, ".restore-old");
  fs.rmSync(/*turbopackIgnore: true*/ old, { recursive: true, force: true });
  fs.mkdirSync(/*turbopackIgnore: true*/ old);
  for (const n of fs.readdirSync(/*turbopackIgnore: true*/ dataDir)) {
    if (SKIP(n)) continue;
    fs.renameSync(/*turbopackIgnore: true*/ path.join(dataDir, n), /*turbopackIgnore: true*/ path.join(old, n));
  }
  for (const n of fs.readdirSync(/*turbopackIgnore: true*/ pending)) {
    fs.renameSync(/*turbopackIgnore: true*/ path.join(pending, n), /*turbopackIgnore: true*/ path.join(dataDir, n));
  }
  fs.rmSync(/*turbopackIgnore: true*/ pending, { recursive: true, force: true });
  console.log("Heimathafen: Sicherung wiederhergestellt (der vorherige Stand liegt in .restore-old).");
  return true;
}
