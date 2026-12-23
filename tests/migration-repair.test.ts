import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { repairMigrations } from "../src/db/repair";

const folder = path.join(__dirname, "..", "drizzle");

/** Migrationsordner, wie ihn der Zweig „packlisten“ hatte: Packlisten als 0019, ohne oder mit „überfällig“ davor. */
function oldFolder(withOverdue: boolean) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hh-mig-"));
  fs.cpSync(folder, dir, { recursive: true });
  const file = path.join(dir, "meta", "_journal.json");
  const journal = JSON.parse(fs.readFileSync(file, "utf8"));
  const entries = journal.entries.filter((e: { idx: number }) => e.idx < (withOverdue ? 20 : 19));
  journal.entries = [...entries, { idx: 20, version: "6", when: 1798003953871, tag: "0020_packlisten", breakpoints: true }];
  fs.writeFileSync(file, JSON.stringify(journal));
  return dir;
}

describe("Update von der alten Packlisten-Fassung", () => {
  for (const withOverdue of [false, true]) {
    it(`läuft durch und behält die Daten (${withOverdue ? "mit" : "ohne"} „überfällig“)`, () => {
      const sqlite = new Database(":memory:");
      const db = drizzle(sqlite);
      migrate(db, { migrationsFolder: oldFolder(withOverdue) });
      sqlite.prepare("insert into trip_bags (family_id, name) values (1, 'Koffer')").run();
      for (let i = 0; i < 2; i++) { repairMigrations(sqlite, folder); migrate(db, { migrationsFolder: folder }); }
      expect(sqlite.prepare("select name from trip_bags").all()).toEqual([{ name: "Koffer" }]);
      expect(sqlite.prepare("select name from pragma_table_info('chores') where name = 'overdue_since'").all()).toHaveLength(1);
      expect(sqlite.prepare("select 1 from settings where key = 'carry_since'").all()).toHaveLength(1);
    });
  }
  it("fasst neue Datenbanken nicht an", () => {
    const sqlite = new Database(":memory:");
    repairMigrations(sqlite, folder);
    migrate(drizzle(sqlite), { migrationsFolder: folder });
    repairMigrations(sqlite, folder);
    expect(sqlite.prepare("select count(*) as n from __drizzle_migrations").get()).toEqual({ n: 21 });
  });
});
