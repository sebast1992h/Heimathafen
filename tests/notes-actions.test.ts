import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "hh-notes-"));
let ctx: Record<string, unknown>;
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirect"); } }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
vi.mock("@/lib/auth", async (orig) => ({ ...(await orig<object>()), getContext: async () => ctx }));

const people = [{ id: 1, name: "Mama", role: "admin", email: "mama@example.org" }, { id: 2, name: "Papa", role: "parent", email: "papa@example.org" }, { id: 3, name: "Mia", role: "child" }];
const as = (id: number, isDisplay = false) => { ctx = { user: people.find((p) => p.id === id), family: { id: 1 }, people, isDisplay, canEdit: id !== 3 && !isDisplay }; };
const fd = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.append(k, v); return f; };

type Db = import("better-sqlite3").Database;
let sql: Db, A: typeof import("@/app/note-actions"), N: typeof import("@/lib/notes");
const all = (q: string) => sql.prepare(q).all() as Record<string, any>[]; // eslint-disable-line @typescript-eslint/no-explicit-any
const open = () => N.openNotes(1, people);

beforeAll(async () => {
  const { getDb } = await import("@/db");
  sql = (getDb() as unknown as { $client: Db }).$client;
  A = await import("@/app/note-actions");
  N = await import("@/lib/notes");
});

describe("Familienpost: Aktionen", () => {
  it("sendet, begrenzt auf 3 ungelesene und vermerkt ohne Text", async () => {
    as(1);
    for (let i = 0; i < 3; i++) expect(await A.sendNote(fd({ toId: "3", text: "Geheimtext" }))).toEqual({ ok: true });
    expect(await A.sendNote(fd({ toId: "3", text: "noch einer" }))).toHaveProperty("error");
    expect(await A.sendNote(fd({ toId: "1", text: "an mich" }))).toHaveProperty("error");
    expect(await A.sendNote(fd({ toId: "2", text: "x".repeat(141) }))).toHaveProperty("error");
    expect(all("select * from audit_activity").length).toBeGreaterThan(0);
    expect(JSON.stringify([all("select * from audit_activity"), all("select * from audit_change")])).not.toContain("Geheimtext");
  });
  it("löscht beim Lesen; an alle erst, wenn alle gelesen haben", async () => {
    sql.exec("delete from notes");
    as(1);
    await A.sendNote(fd({ toId: "all", text: "Pizza" }));
    const id = open()[0].id;
    as(3, true);
    await A.readNote(id, 3);
    expect(open()[0].open).toEqual([2]);
    as(2);
    await A.readNote(id, 3); // am Handy zählt die angemeldete Person
    expect(open()).toEqual([]);
    expect(all("select * from note_reads")).toEqual([]);
  });
  it("lässt am Display keine Zettel zwischen Eltern lesen", async () => {
    as(1);
    await A.sendNote(fd({ toId: "2", text: "Geschenk" }));
    as(2, true);
    await A.readNote(open()[0].id, 2);
    expect(open()).toHaveLength(1);
  });
  it("lehnt Zettel ab, die niemand lesen könnte: Erwachsene ohne Anmeldung", async () => {
    const papa = people[1] as { email?: string }, mail = papa.email;
    papa.email = undefined;
    as(1, true);
    expect(await A.sendNote(fd({ fromId: "1", toId: "2", text: "Hallo" }))).toHaveProperty("error");
    papa.email = mail;
  });
  it("räumt nach der eingestellten Zeit auf und lässt sich ausschalten", async () => {
    as(1);
    expect(await A.saveNoteSettings(fd({ on: "on", days: "2", phrases: "Bin bei Lina" }))).toEqual({ ok: true });
    expect(N.getNoteSettings()).toEqual({ on: true, days: 2, phrases: ["Bin bei Lina"] });
    sql.prepare("update notes set created_at = ?").run(Date.now() - 3 * 86_400_000);
    expect(open()).toEqual([]);
    await A.saveNoteSettings(fd({ days: "3", phrases: "" }));
    expect(await A.sendNote(fd({ toId: "3", text: "Hallo" }))).toHaveProperty("error");
  });
});
