import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "hh-skip-"));
let ctx: Record<string, unknown>;
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirect"); } }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
vi.mock("@/lib/auth", async (orig) => ({ ...(await orig<object>()), getContext: async () => ctx }));

const people = [{ id: 1, name: "Mama", role: "admin" }, { id: 2, name: "Mia", role: "child" }, { id: 3, name: "Ben", role: "child" }];
const view = (canEdit: boolean, isDisplay = false) => {
  ctx = { user: people[canEdit ? 0 : 1], family: { id: 1, timezone: "Europe/Berlin" }, people, tz: "Europe/Berlin", sessionId: "s", isDisplay, canEdit, filterId: null };
};
type Db = import("better-sqlite3").Database;
let sql: Db, A: typeof import("@/app/actions"), U: typeof import("@/app/audit-actions"), today: string;
let add: (d: string, n: number) => string;
const chore = (o: { title?: string; who?: number | null; rotate?: string; start?: string; once?: string; points?: number }) =>
  Number(sql.prepare("insert into chores (family_id, title, assignee_id, rotate_ids, points, needs_approval, starts_on, once_date) values (1, ?, ?, ?, ?, 0, ?, ?)")
    .run(o.title ?? "Zähne", o.who ?? null, o.rotate ?? "", o.points ?? 2, o.start ?? today, o.once ?? null).lastInsertRowid);
const due = async (date = today, now = date) => {
  const { dueOn } = await import("@/lib/due");
  const { applyAssignees } = await import("@/lib/pet-core");
  const { getDb } = await import("@/db");
  const { chores } = await import("@/db/schema");
  return applyAssignees(dueOn(getDb().select().from(chores).all(), date, now), date, []);
};
const count = (t: string) => (sql.prepare(`select count(*) n from ${t}`).get() as { n: number }).n;

beforeAll(async () => {
  sql = ((await import("@/db")).getDb() as unknown as { $client: Db }).$client;
  A = await import("@/app/actions");
  U = await import("@/app/audit-actions");
  const d = await import("@/lib/dates");
  today = d.nowIn("Europe/Berlin").date; add = d.addDays;
  sql.exec("insert into families (id, name, created_at) values (1, 'Test', 0)");
  for (const p of people) sql.prepare("insert into users (id, family_id, name, role, created_at) values (?, 1, ?, ?, 0)").run(p.id, p.name, p.role);
});
beforeEach(() => { sql.exec("delete from chores; delete from chore_completions; delete from chore_skips; delete from point_ledger; delete from treasure_cards; delete from card_members; delete from card_wins; delete from settings where key = 'open_since'"); view(true); });

describe("Für heute auslassen", () => {
  it("nimmt auch Liegengebliebenes weg, ohne Punkte; morgen geht es normal weiter", async () => {
    const id = chore({ who: 2, start: add(today, -5) });
    // zwei Wochentage ohne Nachbarn: tägliche Aufgaben bleiben nie liegen
    const { isoWeekday } = await import("@/lib/dates");
    sql.prepare("update chores set days = ? where id = ?").run(`${isoWeekday(add(today, -4))},${isoWeekday(add(today, 1))}`, id);
    expect((await due())[0].carriedSince).toBe(add(today, -4));
    expect(await A.skipChore(id)).toEqual({ ok: true });
    expect(await due()).toHaveLength(0);
    expect(count("chore_completions") + count("point_ledger")).toBe(0);
    const next = await due(add(today, 1));
    expect(next).toHaveLength(1);
    expect(next[0].carriedSince).toBeUndefined(); // nicht als überfällig
    expect(await due(add(today, 2))).toMatchObject([{ carriedSince: add(today, 1) }]); // morgen Verpasstes zählt wieder
  });
  it("lässt sich zurückholen, direkt oder über den Verlauf", async () => {
    const id = chore({ who: 2 });
    await A.skipChore(id);
    await A.unskipChore(id);
    expect(await due()).toHaveLength(1);
    await A.skipChore(id);
    const act = sql.prepare("select id, detail from audit_activity where action = 'skipChore' order by id desc").get() as { id: number; detail: string };
    expect(act.detail).toBe("Zähne");
    expect(await U.undoActivity(act.id)).toEqual({ ok: true });
    expect(await due()).toHaveLength(1);
  });
  it("dürfen nur Eltern", async () => {
    const id = chore({ who: 2 });
    view(false);
    expect(await A.skipChore(id)).toHaveProperty("error");
    expect(await A.unskipChore(id)).toHaveProperty("error");
    expect(await due()).toHaveLength(1);
  });
  it("nimmt auf Wunsch alle offenen Aufgaben derselben Person mit", async () => {
    const a = chore({ who: 2 }), b = chore({ who: 2, title: "Tisch" }), c = chore({ who: 2, title: "Bett" });
    chore({ who: 3 }); chore({ who: null });
    await A.toggleChore(c, today);
    await A.skipChore(a, true);
    expect(sql.prepare("select chore_id id from chore_skips order by chore_id").all()).toEqual([{ id: a }, { id: b }]);
    expect((await due()).map((x) => x.assigneeId)).toEqual([2, 3, null]); // Erledigtes bleibt stehen
  });
  it("lässt beim Abwechseln dieselbe Person dran", async () => {
    const id = chore({ rotate: "2,3" });
    await A.skipChore(id);
    expect((await due(add(today, 1)))[0].assigneeId).toBe(2);
  });
  it("bringt eine einmalige Aufgabe am nächsten Tag zurück", async () => {
    const id = chore({ who: 2, once: today });
    await A.skipChore(id);
    expect(await due()).toHaveLength(0);
    sql.prepare("insert or replace into settings (key, value) values ('carry_since', ?)").run(today);
    (await import("@/lib/overdue")).rollOverChores(1, add(today, 1));
    expect(await due(add(today, 1))).toHaveLength(1);
  });
  it("wird durch Abhaken hinfällig und lehnt Erledigtes ab", async () => {
    const id = chore({ who: 2 });
    await A.skipChore(id);
    await A.toggleChore(id, today); // z. B. von einem Gerät, das noch den alten Stand zeigt
    expect(count("chore_skips")).toBe(0);
    expect(await A.skipChore(id)).toHaveProperty("error");
    await A.toggleChore(id, today);
    expect(await due()).toHaveLength(1);
  });
  it("schadet einer Schatzkarte nicht", async () => {
    const start = add(today, -2), id = chore({ who: 2, start });
    sql.prepare("insert into treasure_cards (id, family_id, title, days, mode, starts_on, bonus, repeats, active, created_at) values (1, 1, 'Karte', 3, 'each', ?, 0, 0, 1, 0)").run(start);
    sql.prepare("insert into card_members (card_id, user_id, chore_ids) values (1, 2, ?)").run(String(id));
    for (const n of [-2, 0]) sql.prepare("insert into chore_completions (chore_id, date, points_user_id, points, status, created_at) values (?, ?, 2, 2, 'approved', 0)").run(id, add(today, n));
    const { cardStates } = await import("@/lib/cards");
    expect(cardStates(1)[0].tracks[0].streak).toBe(1); // gestern verpasst: neu angefangen
    sql.prepare("insert into chore_skips (chore_id, date, created_at) values (?, ?, 0)").run(id, add(today, -1));
    expect(cardStates(1)[0].tracks[0].streak).toBe(2); // gestern ausgelassen: zählt nicht, schadet nicht
  });
});
