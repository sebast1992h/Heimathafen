import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "@/db";

// Meldet jede abgeschlossene Änderung in der Datenbank (von Seiten, Hintergrundabgleichen, Erinnerungen) an alle offenen Geräte.
// Eigene, lesende Verbindung: PRAGMA data_version ändert sich, sobald eine andere Verbindung etwas speichert.

type Sub = (n: number) => void;
type State = { subs: Set<Sub>; timer: ReturnType<typeof setInterval> | null; conn: Database.Database | null; last: number; n: number };
const g = globalThis as unknown as { __hhLive?: State };
const st = (g.__hhLive ??= { subs: new Set(), timer: null, conn: null, last: -1, n: 0 });
const TICK = Number(process.env.LIVE_TICK_MS) || 700;

function version(): number {
  st.conn ??= new Database(path.join(DATA_DIR, "heimathafen.db"), { readonly: true, fileMustExist: true });
  return Number(st.conn.pragma("data_version", { simple: true }));
}

function tick() {
  try {
    const v = version();
    if (st.last !== -1 && v !== st.last) { st.n++; for (const s of [...st.subs]) s(st.n); }
    st.last = v;
  } catch { /* Datenbank gerade nicht lesbar: beim nächsten Takt erneut */ }
}

/** Abonniert Änderungen; gibt eine Funktion zum Beenden zurück. Der Prüftakt läuft nur, solange jemand zuhört. */
export function subscribe(fn: Sub): () => void {
  if (!fs.existsSync(path.join(DATA_DIR, "heimathafen.db"))) return () => {};
  st.subs.add(fn);
  if (!st.timer) { st.last = -1; tick(); st.timer = setInterval(tick, TICK); }
  return () => {
    st.subs.delete(fn);
    if (!st.subs.size && st.timer) { clearInterval(st.timer); st.timer = null; st.conn?.close(); st.conn = null; }
  };
}
