import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { expect, test } from "vitest";
import { verifySecret } from "../src/lib/auth";

test("Notfallbefehl setzt ein Passwort, mit dem die Anmeldung klappt, und meldet überall ab", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hh-pw-"));
  const db = new Database(path.join(dir, "heimathafen.db"));
  db.exec(`create table users (id integer primary key, name text, role text, email text, password_hash text, active integer);
    create table sessions (id text, user_id integer);
    insert into users values (1,'Papa','admin','papa@test.de','alt',1), (2,'Mia','child',null,null,1);
    insert into sessions values ('a',1), ('b',2);`);
  const env = { ...process.env, DATA_DIR: dir };
  const run = (...a: string[]) => execFileSync("node", ["scripts/reset-password.mjs", ...a], { env, encoding: "utf8" });
  expect(run()).toContain("papa@test.de");
  const password = /^ {2}([a-z2-9]{12})$/m.exec(run("Papa@test.de"))![1];
  const hash = (db.prepare("select password_hash h from users where id=1").get() as { h: string }).h;
  expect(verifySecret(password, hash)).toBe(true);
  expect(db.prepare("select user_id u from sessions").all()).toEqual([{ u: 2 }]);
  expect(spawnSync("node", ["scripts/reset-password.mjs", "nix@test.de"], { env }).status).toBe(1);
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});
