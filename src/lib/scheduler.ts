import { pruneHistory } from "./audit";
import { getFrameSettings } from "./frame";
import { syncImmich } from "./immich";
import { syncAllBring } from "./bring-sync";
import { syncAll } from "./google";
import { backupTick } from "./backup";
import { runReminders } from "./reminder-run";
import { dispatchPending } from "./push";
import { ensureSchoolHolidays } from "./school-holidays";
import { getViewSettings } from "./view-settings";
import { setSetting, getSetting } from "./settings";
import { checkForUpdate } from "./update-check";
import { VERSION } from "./version";
import { getDb } from "@/db";
import { families } from "@/db/schema";
import { nowIn } from "./dates";

const g = globalThis as unknown as { __hhScheduler?: boolean };

/** Gleicht Google-Kalender alle 5 Minuten und Bring!-Listen jede Minute ab (kurz nach dem Start beginnend). */
export function startScheduler() {
  if (g.__hhScheduler) return;
  g.__hhScheduler = true;
  // Die Version steht damit auch in jeder Datensicherung
  try { if (getSetting("app_version") !== VERSION) setSetting("app_version", VERSION); } catch (e) { console.error("Version merken fehlgeschlagen:", e); }
  // Neue Version: stündlich nachsehen, gefragt wird GitHub höchstens einmal am Tag und nur, wenn eingeschaltet
  const update = () => checkForUpdate().catch((e) => console.error("Versionsprüfung fehlgeschlagen:", e));
  setTimeout(() => { update(); setInterval(update, 3_600_000); }, 60_000);
  const run = () => syncAll().catch((e) => console.error("Google-Abgleich fehlgeschlagen:", e));
  setTimeout(() => {
    run();
    setInterval(run, 5 * 60_000);
  }, 20_000);
  // Bring!-Listen jede Minute abgleichen
  const bring = () => syncAllBring().catch((e) => console.error("Bring!-Abgleich fehlgeschlagen:", e));
  setTimeout(() => {
    bring();
    setInterval(bring, 60_000);
  }, 25_000);
  // Fotos aus Immich stündlich abgleichen, wenn der Fotorahmen sie zeigt
  const immich = () => { if (getFrameSettings().source === "immich") syncImmich().catch((e) => console.error("Immich-Abgleich fehlgeschlagen:", e)); };
  setTimeout(() => { immich(); setInterval(immich, 3_600_000); }, 35_000);
  // Erinnerungen: alle 30 Sekunden prüfen, was fällig ist
  const tick = Number(process.env.REMINDER_TICK_MS) || 30_000;
  const remind = () => runReminders().then(dispatchPending).catch((e) => console.error("Erinnerungen fehlgeschlagen:", e));
  setTimeout(() => {
    remind();
    setInterval(remind, tick);
  }, Math.min(10_000, tick));
  // Schulferien: täglich prüfen, ob die gespeicherten Termine neu geladen werden müssen (höchstens wöchentlich)
  const ferien = async () => {
    const vs = getViewSettings();
    if (!vs.showSchoolHolidays) return;
    const fam = getDb().select().from(families).get();
    if (!fam) return;
    await ensureSchoolHolidays(vs.state, nowIn(fam.timezone).date);
  };
  const runFerien = () => ferien().catch((e) => console.error("Schulferien laden fehlgeschlagen:", e));
  setTimeout(() => { runFerien(); setInterval(runFerien, 6 * 3_600_000); }, 40_000);
  // Verlauf: abgelaufene Einträge und Dateien wegräumen
  const prune = () => { try { pruneHistory(); } catch (e) { console.error("Verlauf aufräumen fehlgeschlagen:", e); } };
  setTimeout(() => { prune(); setInterval(prune, 3_600_000); }, 50_000);
  // Datensicherung: jede Minute prüfen, ob die geplante Sicherung fällig ist
  const btick = Number(process.env.BACKUP_TICK_MS) || 60_000;
  const runBackupTick = () => backupTick().catch((e) => console.error("Datensicherung fehlgeschlagen:", e));
  setTimeout(() => { runBackupTick(); setInterval(runBackupTick, btick); }, Math.min(45_000, btick));
}
