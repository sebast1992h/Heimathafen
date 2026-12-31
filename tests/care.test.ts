import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { about, cleanWho, differences, parseHours, suggestion, weekOf, whoText, type Values } from "@/lib/care-core";

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "hh-care-"));
let ctx: Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirect"); } }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
vi.mock("@/lib/auth", async (orig) => ({ ...(await orig<object>()), getContext: async () => ctx }));

const people = [{ id: 1, name: "Mia", role: "admin", email: "m@example.org" }, { id: 2, name: "Jonas", role: "parent", email: "j@example.org" }, { id: 3, name: "Lina", role: "child", email: "l@example.org" }];
const as = (id: number, isDisplay = false, list = people) => { ctx = { user: list.find((p) => p.id === id), family: { id: 1 }, people: list, isDisplay, canEdit: id !== 3 }; };
const fd = (o: Record<string, string | string[]>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) for (const x of [v].flat()) f.append(k, x); return f; };
const v = (thinkWho: string, thinkMin: number, doWho: string, doMin: number): Values => ({ thinkWho, thinkMin, doWho, doMin });

let A: typeof import("@/app/care-actions"), C: typeof import("@/lib/care"), sql: import("better-sqlite3").Database;
const state = () => C.careState(ctx as never);
beforeAll(async () => {
  sql = ((await import("@/db")).getDb() as unknown as { $client: typeof sql }).$client;
  A = await import("@/app/care-actions");
  C = await import("@/lib/care");
});

describe("Alle Hände an Deck: Rechnen", () => {
  it("teilt Gemeinsames, zählt jemand anderes nicht und lässt die Arbeitszeit offen", () => {
    const [a, b] = weekOf([v("1", 60, "1,2", 120), v("x", 999, "2", 30)], [{ id: 1, workMin: 600 }, { id: 2, workMin: null }]);
    expect(a).toEqual({ id: 1, work: 600, think: 60, do: 60, total: 720 });
    expect(b).toEqual({ id: 2, work: null, think: 0, do: 90, total: 90 });
  });
  it("erkennt Unterschiede an der Person und schlägt sonst die Mitte vor", () => {
    expect(differences([v("1", 60, "2", 60), v("1", 15, "1", 60)])).toEqual({ think: false, do: true });
    expect(suggestion([v("1", 60, "x", 0), v("1", 180, "x", 0)])).toEqual(v("1", 120, "x", 0));
    expect(suggestion([v("1", 60, "2", 60), v("2", 60, "2", 60)])).toBeNull();
    expect(suggestion([v("1", 60, "", 0)])).toBeNull();
  });
  it("liest und schreibt Angaben", () => {
    expect([parseHours("38,5"), parseHours(""), parseHours("0"), parseHours("abc"), parseHours("200")]).toEqual([2310, null, 0, undefined, undefined]);
    expect([about(15), about(58), about(200), about(0)]).toEqual(["etwa 15 Min", "etwa 1 Std", "etwa 3,5 Std", "0 Std"]);
    expect([cleanWho("2,1", [1, 2]), cleanWho("3", [1, 2]), cleanWho("1,2", [1, 2, 4]), cleanWho("x", [1])]).toEqual(["1,2", null, null, "x"]);
    expect([whoText("1,2", people.slice(0, 2)), whoText("9", people), whoText("x", people)]).toEqual(["beide", "noch offen", "jemand anderes"]);
  });
});

describe("Alle Hände an Deck: Ablauf", () => {
  it("ist für Kinder und Wanddisplay gesperrt", async () => {
    as(3); expect(await A.startCareRound(fd({ key: "essen" }))).toHaveProperty("error");
    as(1, true); expect(await A.startCareRound(fd({ key: "essen" }))).toHaveProperty("error");
  });
  it("hält Einschätzungen verdeckt, bis beide fertig sind", async () => {
    as(1);
    expect(await A.startCareRound(fd({ key: ["essen", "tiere"], own: "Garten" }))).toEqual({ ok: true });
    const [e, t, g] = state().areas;
    expect([e.title, t.title, g.title]).toEqual(["Essen und Einkauf", "Haustiere", "Garten"]);
    await A.saveCareView(e.id, v("1", 180, "1", 420));
    expect(await A.finishCareView("20")).toHaveProperty("error"); // es fehlen noch Bereiche
    await A.saveCareView(t.id, v("1,2", 60, "x", 60));
    await A.saveCareView(g.id, v("2", 60, "2", 60));
    expect(await A.saveCareView(g.id, v("3", 60, "2", 60))).toHaveProperty("error"); // Kinder zählen nicht
    expect(await A.finishCareView("20")).toEqual({ ok: true });
    expect(await A.saveCareView(e.id, v("2", 15, "2", 15))).toHaveProperty("error");

    as(2);
    expect(state()).toMatchObject({ revealed: false, views: [], mine: [] });
    expect(await A.acceptCareSame()).toHaveProperty("error");
    expect(await A.saveCareArea(fd({ title: "Neu", thinkWho: "1", thinkMin: "60", doWho: "1", doMin: "60" }))).toHaveProperty("error");
    await A.saveCareView(e.id, v("1,2", 60, "1", 180));
    await A.saveCareView(t.id, v("1,2", 180, "x", 0));
    await A.saveCareView(g.id, v("2", 60, "2", 60));
    await A.finishCareView("");
    expect(state().revealed).toBe(true);
    expect(state().views).toHaveLength(6);
    as(1);
    expect(await A.reopenCareView()).toHaveProperty("error");
  });
  it("übernimmt Einiges gesammelt und lässt Verschiedenes offen", async () => {
    as(1);
    await A.acceptCareSame();
    const [e, t, g] = state().areas;
    expect([e.agreedAt, t.thinkMin, g.doMin]).toEqual([null, 120, 60]);
    expect(await A.saveCareArea(fd({ id: String(e.id), title: e.title, thinkWho: "1", thinkMin: "120", doWho: "1", doMin: "300" }))).toEqual({ ok: true });
    expect(state().areas.every((a) => a.agreedAt !== null)).toBe(true);
    expect(await A.saveCareWork(fd({ userId: "2", hours: "40" }))).toHaveProperty("error"); // nur für sich selbst
  });
  it("schreibt nichts in den Verlauf", () => {
    expect(sql.prepare("select count(*) n from audit_activity").get()).toEqual({ n: 0 });
    expect(sql.prepare("select count(*) n from audit_change").get()).toEqual({ n: 0 });
  });
  it("startet neu: Einschätzungen weg, Arbeitszeit und bisheriger Stand bleiben", async () => {
    as(1);
    const [e, , g] = state().areas;
    await A.startCareRound(fd({ areaId: [String(e.id), String(g.id)] }));
    expect(state()).toMatchObject({ revealed: false, mine: [], areas: [{ id: e.id, agreedAt: null, thinkMin: 120 }, { id: g.id }], people: [{ workMin: 1200, ready: false }, { workMin: null }] });
    expect(sql.prepare("select count(*) n from care_views").get()).toEqual({ n: 0 });
  });
  it("einigt sich allein sofort", async () => {
    const solo = [people[0], people[2]];
    sql.exec("delete from care_people; delete from care_areas; delete from care_views");
    as(1, false, solo);
    await A.startCareRound(fd({ key: "essen" }));
    await A.saveCareView(state().areas[0].id, v("1", 60, "1", 60));
    await A.finishCareView("0");
    expect(state().areas[0].agreedAt).not.toBeNull();
  });
});
