import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { occursOn } from "@/lib/rules";

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "hh-turn-"));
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
beforeEach(() => sql.exec("delete from chores; delete from chore_completions; delete from point_ledger; delete from chore_categories; delete from settings where key = 'open_since'"));

const form = (o: Record<string, string | string[]>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) for (const x of [v].flat()) f.append(k, x); return f; };
const rows = () => sql.prepare("select * from chores order by id").all() as { id: number; rotate_ids: string; category_id: number | null; assignee_id: number | null; remind_time: string | null; repeat_since: string | null }[];
const due = async (date = today) => {
  const { dueOn } = await import("@/lib/due");
  const { applyAssignees } = await import("@/lib/pet-core");
  const { getDb } = await import("@/db");
  const { chores } = await import("@/db/schema");
  return applyAssignees(dueOn(getDb().select().from(chores).all(), date, today), date, []);
};
const ago = async (n: number) => (await import("@/lib/dates")).addDays(today, -n);

describe("Abwechseln bei normalen Aufgaben", () => {
  it("speichert Reihenfolge, Erinnerung und neue Kategorie", async () => {
    view({ display: false });
    expect(await A.saveChore(form({ title: "Müll", recurrence: "repeat", rhythm: "w1", rotate: ["3", "2"], remindTime: "18:00", newCategory: "Haushalt" }))).toEqual({ ok: true });
    expect(await A.saveChore(form({ title: "Bad", recurrence: "repeat", rhythm: "w1", newCategory: "haushalt" }))).toEqual({ ok: true });
    const [muell, bad] = rows();
    expect(muell).toMatchObject({ rotate_ids: "3,2", assignee_id: null, remind_time: "18:00" });
    expect(bad.category_id).toBe(muell.category_id);
    expect(sql.prepare("select count(*) n from chore_categories").get()).toEqual({ n: 1 });
  });
  it("lehnt Abwechseln mit nur einer Person ab", async () => {
    view({ display: false });
    expect(await A.saveChore(form({ title: "Müll", recurrence: "repeat", rhythm: "w1", rotate: "2" }))).toHaveProperty("error");
  });
  it("wechselt mit dem Haken und geht beim Ablehnen zurück", async () => {
    view({ display: false });
    await A.saveChore(form({ title: "Müll", recurrence: "repeat", rhythm: "w1", rotate: ["2", "3"], needsApproval: "on", points: "2" }));
    view({ display: true });
    const id = rows()[0].id, tomorrow = await ago(-1);
    expect((await due())[0].assigneeId).toBe(2);
    expect((await due(tomorrow))[0].assigneeId).toBe(2);
    await A.toggleChore(id, today);
    expect((await due())[0].assigneeId).toBe(2);
    expect((await due(tomorrow))[0].assigneeId).toBe(3); // schon vor der Freigabe
    view({ display: true, canEdit: true });
    await A.rejectCompletion((sql.prepare("select id from chore_completions").get() as { id: number }).id);
    expect((await due(tomorrow))[0].assigneeId).toBe(2);
  });
});

describe("Liegengebliebenes bleibt stehen", () => {
  it("einmal, bei derselben Person, bis zum Haken", async () => {
    const start = await ago(10), third = await ago(3);
    const { isoWeekday } = await import("@/lib/dates");
    const days = [third, await ago(2), await ago(-1)].map(isoWeekday).join(",");
    sql.prepare("insert into chores (family_id, title, days, rotate_ids, points, needs_approval, starts_on) values (1, 'Müll', ?, '2,3', 1, 0, ?)").run(days, start);
    sql.prepare("insert into chore_completions (chore_id, date, points_user_id, points, status, created_at) values (?, ?, 2, 1, 'approved', 0)").run(rows()[0].id, third);
    let list = await due();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ assigneeId: 3, carriedSince: await ago(2) });
    view({ display: true });
    await A.toggleChore(rows()[0].id, today);
    list = await due(await ago(-1));
    expect(list[0].assigneeId).toBe(2);
    expect(sql.prepare("select points_user_id u from chore_completions order by date desc").get()).toEqual({ u: 3 });
  });
  it("Wochenaufgabe steht am nächsten Tag noch da, aber nichts von vor dem Update", async () => {
    const { isoWeekday } = await import("@/lib/dates");
    const yesterday = await ago(1);
    sql.prepare("insert into chores (family_id, title, days, starts_on) values (1, 'Bad', ?, ?)").run(String(isoWeekday(yesterday)), await ago(30));
    sql.prepare("insert into settings (key, value) values ('open_since', ?)").run(today);
    expect(await due()).toHaveLength(0);
    sql.prepare("update settings set value = ? where key = 'open_since'").run(await ago(2));
    expect((await due())[0].carriedSince).toBe(yesterday);
    expect(await due(await ago(-1))).toHaveLength(0); // nur heute, nicht im Voraus
  });
});

describe("Kategorien", () => {
  it("löschen behält die Aufgaben", async () => {
    view({ display: false });
    expect(await A.saveChoreCategory(form({ name: "Garten", emoji: "🌳" }))).toEqual({ ok: true });
    expect(await A.saveChoreCategory(form({ name: "garten" }))).toHaveProperty("error");
    const id = (sql.prepare("select id from chore_categories").get() as { id: number }).id;
    await A.saveChore(form({ title: "Rasen", recurrence: "repeat", rhythm: "w1", categoryId: String(id) }));
    expect(rows()[0].category_id).toBe(id);
    await A.deleteChoreCategory(id);
    expect(rows()[0].category_id).toBeNull();
    expect(rows()).toHaveLength(1);
  });
});
