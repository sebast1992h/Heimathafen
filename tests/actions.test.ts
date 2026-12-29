import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { occursOn } from "@/lib/rules";

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "hh-who-"));
let ctx: Record<string, unknown>;
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirect"); } }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
vi.mock("@/lib/auth", async (orig) => ({ ...(await orig<object>()), getContext: async () => ctx }));

const people = [{ id: 1, name: "Mama", role: "admin" }, { id: 2, name: "Mia", role: "child" }, { id: 3, name: "Ben", role: "child" }];
const view = (o: { display: boolean; filter?: number; canEdit?: boolean }) => {
  ctx = { user: people[0], family: { id: 1, timezone: "Europe/Berlin" }, people, tz: "Europe/Berlin", sessionId: "s", isDisplay: o.display, canEdit: o.canEdit ?? !o.display, filterId: o.filter ?? null };
};
type Db = import("better-sqlite3").Database;
let sql: Db, A: typeof import("@/app/actions"), P: typeof import("@/app/pet-actions"), today: string;
const ledger = () => sql.prepare("select user_id u, delta d from point_ledger order by id").all();
const chore = (o: { approval?: number; assignee?: number | null; pet?: boolean; points?: number }) =>
  Number(sql.prepare("insert into chores (family_id, title, emoji, assignee_id, points, needs_approval, starts_on, pet_id, pet_kind, time_of_day) values (1, 'Gassi', '🐕', ?, ?, ?, '2026-01-01', ?, ?, 'day')")
    .run(o.assignee ?? null, o.points ?? 5, o.approval ?? 0, o.pet ? 1 : null, o.pet ? "walk" : null).lastInsertRowid);

beforeAll(async () => {
  const { getDb } = await import("@/db");
  sql = (getDb() as unknown as { $client: Db }).$client;
  A = await import("@/app/actions");
  P = await import("@/app/pet-actions");
  today = (await import("@/lib/dates")).nowIn("Europe/Berlin").date;
  sql.exec("insert into families (id, name, created_at) values (1, 'Test', 0)");
  for (const p of people) sql.prepare("insert into users (id, family_id, name, role, created_at) values (?, 1, ?, ?, 0)").run(p.id, p.name, p.role);
  sql.exec("insert into pets (id, family_id, name, species, created_at) values (1, 1, 'Bello', 'dog', 0)");
});
beforeEach(() => sql.exec("delete from chores; delete from chore_completions; delete from point_ledger; delete from pet_logs"));

describe("Wer war’s? bei allgemeinen Aufgaben", () => {
  it("gibt die Punkte der angetippten Person, auch wenn oben eine andere gewählt ist", async () => {
    view({ display: true, filter: 3 });
    expect(await A.toggleChore(chore({}), today, 2)).toHaveProperty("ok");
    expect(ledger()).toEqual([{ u: 2, d: 5 }]);
  });
  it("bucht nach der Freigabe auf die angetippte Person", async () => {
    view({ display: true });
    await A.toggleChore(chore({ approval: 1 }), today, 2);
    expect(ledger()).toEqual([]);
    view({ display: true, canEdit: true });
    await A.approveCompletion((sql.prepare("select id from chore_completions").get() as { id: number }).id);
    expect(ledger()).toEqual([{ u: 2, d: 5 }]);
  });
});

describe("Pflege-Knopf am Display", () => {
  it("fragt bei einer allgemeinen Aufgabe mit Punkten nach und trägt vorher nichts ein", async () => {
    chore({ pet: true });
    view({ display: true, filter: 3 });
    expect(await P.logPet(1, "walk", 3)).toEqual({ ask: { task: "🐕 Gassi", points: 5 } });
    expect(sql.prepare("select count(*) n from pet_logs").get()).toEqual({ n: 0 });
    expect(await P.logPet(1, "walk", 2, false, true)).toEqual({ ok: true });
    expect(ledger()).toEqual([{ u: 2, d: 5 }]);
    expect(sql.prepare("select user_id u from pet_logs").all()).toEqual([{ u: 2 }]);
  });
  it("fragt nicht bei fester Person, ohne Punkte oder am eigenen Gerät", async () => {
    view({ display: true });
    chore({ pet: true, assignee: 3 });
    expect(await P.logPet(1, "walk")).toEqual({ ok: true });
    expect(ledger()).toEqual([{ u: 3, d: 5 }]);
    sql.exec("delete from chores; delete from pet_logs; delete from point_ledger");
    chore({ pet: true, points: 0 });
    expect(await P.logPet(1, "walk")).toEqual({ ok: true });
    sql.exec("delete from chores; delete from pet_logs");
    view({ display: false });
    chore({ pet: true });
    expect(await P.logPet(1, "walk")).toEqual({ ok: true });
    expect(ledger()).toEqual([{ u: 1, d: 5 }]);
  });
});

describe("Tier-Eintrag zurücknehmen", () => {
  const log = () => (sql.prepare("select id from pet_logs").get() as { id: number }).id;
  it("öffnet die miterledigte Aufgabe und bucht die Punkte zurück", async () => {
    view({ display: true });
    chore({ pet: true });
    await P.logPet(1, "walk", 2, false, true);
    expect(await P.undoPetLog(log())).toEqual({ ok: true });
    expect(ledger()).toEqual([{ u: 2, d: 5 }, { u: 2, d: -5 }]);
    expect(sql.prepare("select count(*) n from chore_completions").get()).toEqual({ n: 0 });
  });
  it("lässt freigegebene Aufgaben am gesperrten Display in Ruhe", async () => {
    view({ display: true });
    chore({ pet: true, approval: 1 });
    await P.logPet(1, "walk", 2, false, true);
    sql.exec("update chore_completions set status = 'approved'");
    expect(await P.undoPetLog(log())).toHaveProperty("error");
    expect(sql.prepare("select count(*) n from pet_logs").get()).toEqual({ n: 1 });
  });
});

const fd = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.append(k, v); return f; };

describe("Schätze ohne genug Punkte", () => {
  it("lehnt ab und zählt offene Anfragen mit", async () => {
    view({ display: false });
    sql.exec("delete from redemptions; insert into rewards (id, family_id, title, cost) values (1, 1, 'Eis', 10)");
    sql.prepare("insert into point_ledger (user_id, delta, reason, created_at) values (2, 15, 'x', 0)").run();
    expect(await A.requestRedemption(1, fd({ personId: "3" }))).toHaveProperty("error");
    expect(await A.requestRedemption(1, fd({ personId: "2" }))).toEqual({ ok: true });
    expect(await A.requestRedemption(1, fd({ personId: "2" }))).toEqual({ error: "Dafür fehlen noch 5 Punkte. Offene Anfragen sind schon abgezogen." });
  });
});

describe("Serientermine", () => {
  type Ev = { id: number; title: string; date: string; repeat: string; skipDates: string; endDate: null };
  const rows = () => sql.prepare("select id, title, date, repeat, skip_dates skipDates, end_date endDate from events order by id").all() as Ev[];
  beforeEach(() => { sql.exec("delete from events"); sql.exec("insert into events (id, family_id, title, date, start_time, end_time, repeat) values (1, 1, 'Training', '2027-01-05', '17:00', '18:00', 'weekly')"); view({ display: false }); });
  it("löscht nur den einen Termin", async () => {
    expect(await A.deleteEvent(1, "2027-01-12")).toEqual({ ok: true });
    const [s] = rows();
    expect(["2027-01-05", "2027-01-12", "2027-01-19"].map((d) => occursOn(s, d))).toEqual([true, false, true]);
    expect(await A.deleteEvent(1, "2027-01-12")).toHaveProperty("error");
    expect(await A.deleteEvent(1, "2027-01-13")).toHaveProperty("error");
  });
  it("ändert nur den einen Termin und lässt die Serie stehen", async () => {
    expect(await A.saveEvent(fd({ id: "1", onlyDay: "2027-01-12", title: "Training (Halle)", date: "2027-01-13", startTime: "16:00", endTime: "17:00" }))).toEqual({ ok: true });
    const [s, one] = rows();
    expect(s).toMatchObject({ title: "Training", skipDates: "2027-01-12" });
    expect(one).toMatchObject({ title: "Training (Halle)", date: "2027-01-13", repeat: "none" });
  });
  it("löscht ohne Tag die ganze Serie; gesperrt fragt das Formular nach der PIN", async () => {
    view({ display: true });
    expect(await A.deleteEvent(1)).toMatchObject({ locked: true });
    view({ display: false });
    await A.deleteEvent(1);
    expect(rows()).toEqual([]);
  });
});
