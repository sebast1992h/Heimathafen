import type Database from "better-sqlite3";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

// Die Packlisten liefen zuerst als Migration 0019 und heißen jetzt 0020 (gleiches SQL).
const OLD_PACKLISTEN = 1798003953871; // Zeitstempel der alten Fassung
const NEW_PACKLISTEN = 1798009620708; // Zeitstempel von 0020_packlisten

/**
 * Datenbanken, die schon die alte Fassung bekommen haben: Sonst würde 0020 die Tabellen ein zweites Mal anlegen
 * und 0019_ueberfaellig (älterer Zeitstempel) übersprungen. Läuft vor migrate() und ändert sonst nichts.
 */
export function repairMigrations(sqlite: Database.Database, folder: string) {
  if (!sqlite.prepare("select 1 from sqlite_master where name = '__drizzle_migrations'").get()) return;
  const has = sqlite.prepare("select 1 from __drizzle_migrations where created_at = ?");
  if (!has.get(OLD_PACKLISTEN) || has.get(NEW_PACKLISTEN)) return;
  const read = (tag: string) => fs.readFileSync(path.join(folder, `${tag}.sql`), "utf8");
  sqlite.transaction(() => {
    if (!sqlite.prepare("select 1 from pragma_table_info('chores') where name = 'overdue_since'").get())
      for (const stmt of read("0019_ueberfaellig").split("--> statement-breakpoint")) sqlite.exec(stmt);
    sqlite.prepare("insert into __drizzle_migrations (hash, created_at) values (?, ?)")
      .run(crypto.createHash("sha256").update(read("0020_packlisten")).digest("hex"), NEW_PACKLISTEN);
  }).immediate();
}
