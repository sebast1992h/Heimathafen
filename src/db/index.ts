import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import fs from "node:fs";
import path from "node:path";
import * as schema from "./schema";
import { repairMigrations } from "./repair";
import { installAuditTriggers } from "./audit-triggers";
import { applyPendingRestore } from "../lib/restore-pending";

export const DATA_DIR = process.env.DATA_DIR ?? path.join(process.cwd(), "data");

function create() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  applyPendingRestore(DATA_DIR); // vorbereitete Wiederherstellung einspielen, bevor die Datenbank geöffnet wird
  const sqlite = new Database(path.join(DATA_DIR, "heimathafen.db"));
  sqlite.pragma("journal_mode = WAL");
  const db = drizzle(sqlite, { schema });
  const migrationsFolder = path.join(process.cwd(), "drizzle");
  repairMigrations(sqlite, migrationsFolder);
  migrate(db, { migrationsFolder });
  installAuditTriggers(sqlite);
  return db;
}

const g = globalThis as unknown as { __hhDb?: ReturnType<typeof create> };

/** Öffnet die Datenbank beim ersten Zugriff (nicht schon beim Build). */
export function getDb() {
  return (g.__hhDb ??= create());
}
