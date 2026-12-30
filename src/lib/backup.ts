import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { getDb, DATA_DIR } from "@/db";
import { families } from "@/db/schema";
import { nowIn } from "./dates";
import { getSetting, setSetting } from "./settings";
import { backupDue, backupName, clampKeep, parseBackupName, pickToDelete, unsafeTarLine, type BackupInfo } from "./backup-core";
import { SKIP } from "./restore-pending";
import { explain, UserError } from "./errors";
import { dirResponds } from "./reach";
import journal from "../../drizzle/meta/_journal.json";

const run = promisify(execFile);

/** Zielordner im Container. Im Compose-Setup ist das `/backups`, eingebunden aus BACKUP_DIR (z. B. ein Netzlaufwerk). */
export const backupDir = () => process.env.BACKUP_DIR ?? path.join(/*turbopackIgnore: true*/ process.cwd(), "backups");

export type BackupSettings = { enabled: boolean; at: string; keep: number; lastAt: string | null; lastOk: boolean | null; lastMsg: string };

export function getBackupSettings(): BackupSettings {
  return {
    enabled: getSetting("backup_on") === "1",
    at: getSetting("backup_at") ?? "03:00",
    keep: clampKeep(getSetting("backup_keep") ?? 7),
    lastAt: getSetting("backup_last_at"),
    lastOk: getSetting("backup_last_ok") === null ? null : getSetting("backup_last_ok") === "1",
    lastMsg: getSetting("backup_last_msg") ?? "",
  };
}

export type BackupFile = BackupInfo & { size: number };

export function listBackups(): { files: BackupFile[]; error: string | null } {
  const dir = backupDir();
  try {
    const files = fs.readdirSync(/*turbopackIgnore: true*/ dir)
      .map(parseBackupName).filter((x): x is BackupInfo => !!x)
      .map((x) => ({ ...x, size: fs.statSync(/*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ dir, x.name)).size }))
      .sort((a, b) => b.name.localeCompare(a.name));
    return { files, error: null };
  } catch {
    return { files: [], error: "Der Sicherungsordner ist nicht erreichbar." };
  }
}

/** Prüft Zielordner: vorhanden, beschreibbar, nicht auf demselben Datenträger wie die Daten. */
export function checkTarget(): { ok: boolean; message: string; sameDisk: boolean } {
  const dir = backupDir();
  try {
    fs.mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true });
    const probe = path.join(/*turbopackIgnore: true*/ dir, `.schreibtest-${process.pid}`);
    fs.writeFileSync(/*turbopackIgnore: true*/ probe, "ok");
    fs.rmSync(/*turbopackIgnore: true*/ probe, { force: true });
  } catch {
    return { ok: false, sameDisk: false, message: "In den Sicherungsordner kann nicht geschrieben werden. Bei einem Netzlaufwerk muss der Benutzer mit der Nummer 1000 schreiben dürfen (siehe Hilfe, Stichwort „Netzlaufwerk“)." };
  }
  let sameDisk = false;
  try { sameDisk = fs.statSync(/*turbopackIgnore: true*/ dir).dev === fs.statSync(/*turbopackIgnore: true*/ DATA_DIR).dev; } catch {}
  return { ok: true, sameDisk, message: "" };
}

const tmpName = () => `.backup-tmp-${process.pid}-${Date.now()}`;

/** Erstellt eine Sicherung (Datenbank-Schnappschuss, Bilder, Schlüssel) und räumt danach alte auf. */
export async function runBackup(kind: "auto" | "manual" | "safety" = "manual"): Promise<{ ok: boolean; message: string; name?: string }> {
  const fam = getDb().select().from(families).get();
  const now = nowIn(fam?.timezone ?? "Europe/Berlin");
  const dir = backupDir();
  const stage = path.join(/*turbopackIgnore: true*/ DATA_DIR, tmpName());
  const name = backupName(now.date, `${now.time}:${String(new Date().getSeconds()).padStart(2, "0")}`, kind === "safety"); // mit Sekunden, damit zwei Sicherungen in einer Minute sich nicht überschreiben
  const target = path.join(/*turbopackIgnore: true*/ dir, name), part = target + ".part";
  try {
    if (!(await dirResponds(dir))) throw new UserError("Das Netzlaufwerk antwortet nicht.");
    const t = checkTarget();
    if (!t.ok) throw new UserError(t.message);
    fs.mkdirSync(/*turbopackIgnore: true*/ stage, { recursive: true });
    // Konsistenter Schnappschuss der laufenden Datenbank (auch mit offenem WAL)
    await (getDb() as unknown as { $client: Database.Database }).$client.backup(path.join(/*turbopackIgnore: true*/ stage, "heimathafen.db"));
    for (const n of fs.readdirSync(/*turbopackIgnore: true*/ DATA_DIR)) {
      if (SKIP(n) || n.startsWith("heimathafen.db")) continue;
      fs.cpSync(/*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ DATA_DIR, n), /*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ stage, n), { recursive: true, dereference: false });
    }
    await run("tar", ["czf", part, "-C", stage, "."]);
    fs.renameSync(/*turbopackIgnore: true*/ part, /*turbopackIgnore: true*/ target);
    // Erst nach erfolgreicher neuer Sicherung die überzähligen löschen
    const keep = getBackupSettings().keep;
    for (const old of pickToDelete(fs.readdirSync(/*turbopackIgnore: true*/ dir), keep)) fs.rmSync(/*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ dir, old), { force: true });
    if (kind !== "safety") record(true, `Gesichert: ${name}`, now, kind);
    return { ok: true, message: `Gesichert: ${name}`, name };
  } catch (e) {
    if (await dirResponds(dir)) try { fs.rmSync(/*turbopackIgnore: true*/ part, { force: true }); } catch {}
    const msg = `Sicherung fehlgeschlagen: ${explain(e, "Die Sicherung")}`;
    if (kind !== "safety") record(false, msg, now, kind);
    console.error(msg);
    return { ok: false, message: msg };
  } finally {
    fs.rmSync(/*turbopackIgnore: true*/ stage, { recursive: true, force: true });
  }
}

function record(ok: boolean, msg: string, now: { date: string; time: string }, kind: string) {
  setSetting("backup_last_at", `${now.date} ${now.time}`);
  setSetting("backup_last_ok", ok ? "1" : "0");
  setSetting("backup_last_msg", msg.slice(0, 300));
  if (kind === "auto") setSetting("backup_last_day", now.date); // geplante Sicherung: pro Tag nur ein Versuch
}

let ticking = false;
/** Vom Scheduler jede Minute aufgerufen. */
export async function backupTick(): Promise<void> {
  if (ticking) return; // eine langsame Sicherung läuft noch
  ticking = true;
  try { await tick(); } finally { ticking = false; }
}

async function tick(): Promise<void> {
  const s = getBackupSettings();
  const fam = getDb().select().from(families).get();
  if (!fam) return;
  const now = nowIn(fam.timezone);
  if (backupDue({ enabled: s.enabled, at: s.at, today: now.date, now: now.time, lastDate: getSetting("backup_last_day") })) await runBackup("auto");
}

/**
 * Bereitet die Wiederherstellung vor: Archiv prüfen und nach `.restore-pending` entpacken.
 * Eingespielt wird beim nächsten Start (siehe applyPendingRestore).
 */
export async function stageRestore(name: string): Promise<{ ok: boolean; message: string }> {
  if (!parseBackupName(name)) return { ok: false, message: "Ungültiger Dateiname." };
  const file = path.join(/*turbopackIgnore: true*/ backupDir(), name);
  const pending = path.join(/*turbopackIgnore: true*/ DATA_DIR, ".restore-pending");
  try {
    if (!(await dirResponds(backupDir()))) return { ok: false, message: "Das Netzlaufwerk antwortet nicht." };
    if (!fs.existsSync(/*turbopackIgnore: true*/ file)) return { ok: false, message: "Die Sicherung wurde nicht gefunden." };
    const { stdout } = await run("tar", ["tvzf", file], { maxBuffer: 32 * 1024 * 1024 });
    if (stdout.split("\n").some(unsafeTarLine)) return { ok: false, message: "Die Sicherung enthält unzulässige Einträge und wurde nicht eingespielt." };
    fs.rmSync(/*turbopackIgnore: true*/ pending, { recursive: true, force: true });
    fs.mkdirSync(/*turbopackIgnore: true*/ pending, { recursive: true });
    await run("tar", ["xzf", file, "-C", pending, "--no-same-owner", "--no-same-permissions"]);
    // Die Datenbank in der Sicherung muss heil sein und zu Heimathafen gehören
    const dbFile = path.join(/*turbopackIgnore: true*/ pending, "heimathafen.db");
    if (!fs.existsSync(/*turbopackIgnore: true*/ dbFile)) throw new UserError("Keine Datenbank in der Sicherung.");
    const chk = new Database(dbFile, { readonly: true, fileMustExist: true });
    try {
      if (chk.pragma("integrity_check", { simple: true }) !== "ok") throw new UserError("Die Datenbank in der Sicherung ist beschädigt.");
      if (!chk.prepare("select 1 from sqlite_master where name='families'").get()) throw new UserError("Das ist keine Heimathafen-Sicherung.");
      // Eine neuere Datenbank kann diese Version nicht lesen: die Datenbank wird nie rückwärts umgebaut
      const applied = chk.prepare("select 1 from sqlite_master where name='__drizzle_migrations'").get() ? (chk.prepare("select count(*) n from __drizzle_migrations").get() as { n: number }).n : 0;
      if (applied > journal.entries.length) throw new UserError("Die Sicherung stammt aus einer neueren Version von Heimathafen. Bitte zuerst Heimathafen aktualisieren.");
    } finally { chk.close(); }
    return { ok: true, message: "Vorbereitet." };
  } catch (e) {
    fs.rmSync(/*turbopackIgnore: true*/ pending, { recursive: true, force: true });
    return { ok: false, message: e instanceof UserError ? e.message : `Die Sicherung konnte nicht eingespielt werden. ${explain(e, "Die Wiederherstellung")}` };
  }
}
