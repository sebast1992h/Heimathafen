/** Familien-Tafel: die Startansicht des Wanddisplays. */
export type BoardSettings = {
  on: boolean;
  backMin: number; // nach so vielen Minuten ohne Berührung zurück zur Tafel (0 = nie)
  boardSec: number; // Wechsel mit dem Fotorahmen: so lange Tafel …
  photoSec: number; // … und so lange Fotos
};

/** Fotorahmen und Tafel wechseln sich ab: nach der Ruhezeit zuerst Fotos, dann die Tafel, dann wieder Fotos. */
export function framePhase(idleMs: number, idleMin: number, b: Pick<BoardSettings, "boardSec" | "photoSec">): "photos" | "board" {
  const since = Math.max(0, idleMs - idleMin * 60_000);
  return since % ((b.photoSec + b.boardSec) * 1000) < b.photoSec * 1000 ? "photos" : "board";
}

/** Nach dieser Zeit ohne Berührung wird auch ein vergessener Dialog oder die Verwaltung verlassen. */
export const FORGOTTEN_MS = 10 * 60_000;

/** Seiten, auf denen man länger liest oder einstellt, ohne zu tippen. */
export const slowPage = (path: string) => path.startsWith("/verwaltung") || path.startsWith("/hilfe");

/** Soll das Display jetzt zur Tafel zurückkehren? */
export function shouldReturn(o: { backMin: number; idleMs: number; path: string; busy: boolean; except?: string }): boolean {
  if (o.backMin <= 0 || o.idleMs < o.backMin * 60_000) return false;
  if (o.path === "/tafel" || o.path === "/morgen" || o.path === o.except) return false;
  if ((o.busy || slowPage(o.path)) && o.idleMs < Math.max(FORGOTTEN_MS, o.backMin * 60_000)) return false;
  return true;
}
