/** Reine Logik der Datensicherung (ohne Dateizugriff, daher testbar). */

export const BACKUP_RE = /^heimathafen-(vor-restore-)?(\d{8})-(\d{6})\.tar\.gz$/;
export const KEEP_SAFETY = 3; // Sicherheitskopien vor einer Wiederherstellung

const p2 = (n: number) => String(n).padStart(2, "0");

/** heimathafen-20261221-140500.tar.gz bzw. heimathafen-vor-restore-… */
export function backupName(date: string, time: string, safety = false): string {
  const d = date.replaceAll("-", ""), t = time.split(":").concat("00").slice(0, 3).map((x) => p2(Number(x))).join("");
  return `heimathafen-${safety ? "vor-restore-" : ""}${d}-${t}.tar.gz`;
}

export type BackupInfo = { name: string; safety: boolean; date: string; time: string };

export function parseBackupName(name: string): BackupInfo | null {
  const m = BACKUP_RE.exec(name);
  if (!m) return null;
  const d = m[2], t = m[3];
  return { name, safety: !!m[1], date: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`, time: `${t.slice(0, 2)}:${t.slice(2, 4)}` };
}

/** Welche Dateien nach einer neuen Sicherung gelöscht werden: nur eigene Dateien, die ältesten zuerst. */
export function pickToDelete(names: string[], keep: number): string[] {
  const mine = names.map(parseBackupName).filter((x): x is BackupInfo => !!x);
  const del = (list: BackupInfo[], n: number) => list.map((x) => x.name).sort().reverse().slice(Math.max(1, n));
  return [...del(mine.filter((x) => !x.safety), keep), ...del(mine.filter((x) => x.safety), KEEP_SAFETY)];
}

export const clampKeep = (v: unknown) => Math.min(100, Math.max(1, Math.round(Number(v)) || 7));

/** Ist heute noch eine geplante Sicherung fällig? (täglich zur eingestellten Uhrzeit, nachgeholt falls verpasst) */
export function backupDue(o: { enabled: boolean; at: string; today: string; now: string; lastDate: string | null }): boolean {
  return o.enabled && o.lastDate !== o.today && o.now >= o.at;
}

/** Zeile aus `tar -tvzf`: Verknüpfungen, Geräte, absolute Pfade und `..` sind nicht erlaubt. */
export function unsafeTarLine(line: string): boolean {
  if (!line.trim()) return false;
  const type = line[0];
  if (type !== "-" && type !== "d") return true; // Link, Gerät, FIFO …
  const m = / \d{4}-\d{2}-\d{2} \d{2}:\d{2}(?::\d{2})? (.*)$/.exec(line);
  const path = m ? m[1] : line;
  return path.startsWith("/") || path.split("/").includes("..");
}
