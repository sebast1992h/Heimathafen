import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "hh-update-"));
let U: typeof import("@/lib/update-check"), S: typeof import("@/lib/settings");
let sql: import("better-sqlite3").Database;
let tag: unknown = "v99.1.0", calls = 0, broken = false;
vi.stubGlobal("fetch", async () => { calls++; if (broken) throw new Error("offline"); return Response.json({ tag_name: tag }); });

beforeAll(async () => {
  sql = (await import("@/db")).getDb().$client;
  [U, S] = await Promise.all([import("@/lib/update-check"), import("@/lib/settings")]);
  sql.prepare("insert into families (id,name,created_at) values (1,'Test',1)").run();
  const u = sql.prepare("insert into users (id,family_id,name,role,color_key,email,password_hash,active,created_at) values (?,1,?,?,'teal',?,'x',1,1)");
  u.run(1, "Papa", "admin", "papa@test.de"); u.run(2, "Mia", "child", "mia@test.de");
});
const notes = () => sql.prepare("select user_id u, title, body from notifications").all();

describe("Hinweis auf neue Versionen", () => {
  it("fragt ohne Einschalten nicht bei GitHub nach", async () => {
    await U.checkForUpdate(true);
    expect(calls).toBe(0);
    expect(U.updateInfo().newer).toBeNull();
  });
  it("meldet eine neuere Version einmal, nur den Eltern, und fragt höchstens täglich", async () => {
    S.setSetting("update_check", "1");
    await U.checkForUpdate(false, 1_000_000_000);
    await U.checkForUpdate(false, 1_000_000_000 + 3_600_000);
    expect(calls).toBe(1);
    await U.checkForUpdate(false, 1_000_000_000 + 25 * 3_600_000);
    expect(calls).toBe(2);
    expect(U.updateInfo().newer).toBe("99.1.0");
    expect(notes()).toEqual([expect.objectContaining({ u: 1, title: "Neue Version verfügbar" })]);
  });
  it("übersteht Ausfall und Unsinn", async () => {
    broken = true; await U.checkForUpdate(true);
    expect(U.updateInfo()).toMatchObject({ failed: true, newer: "99.1.0" });
    broken = false; tag = "<script>"; await U.checkForUpdate(true);
    expect(U.updateInfo()).toMatchObject({ failed: false, newer: "99.1.0" });
  });
});
