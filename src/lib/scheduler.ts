import { syncAllBring } from "./bring-sync";
import { syncAll } from "./google";
import { runReminders } from "./reminder-run";

const g = globalThis as unknown as { __hhScheduler?: boolean };

/** Gleicht Google-Kalender alle 5 Minuten und Bring!-Listen jede Minute ab (kurz nach dem Start beginnend). */
export function startScheduler() {
  if (g.__hhScheduler) return;
  g.__hhScheduler = true;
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
  // Erinnerungen: alle 30 Sekunden prüfen, was fällig ist
  const tick = Number(process.env.REMINDER_TICK_MS) || 30_000;
  const remind = () => runReminders().catch((e) => console.error("Erinnerungen fehlgeschlagen:", e));
  setTimeout(() => {
    remind();
    setInterval(remind, tick);
  }, Math.min(10_000, tick));
}
