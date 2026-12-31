import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { about, cleanWho, differences, MOMENT_MAX, parseHours, reviewReminderDue, suggestion, thanksForArea, thanksForMoment, weekOf, whoText, type Values } from "@/lib/care-core";

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "hh-care-"));
let ctx: Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirect"); } }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
vi.mock("@/lib/auth", async (orig) => ({ ...(await orig<object>()), getContext: async () => ctx }));

const people = [{ id: 1, name: "Mia", role: "admin", email: "m@example.org" }, { id: 2, name: "Jonas", role: "parent", email: "j@example.org" }, { id: 3, name: "Lina", role: "child", email: "l@example.org" }];
const as = (id: number, isDisplay = false, list = people) => { ctx = { user: list.find((p) => p.id === id), family: { id: 1 }, people: list, isDisplay, canEdit: id !== 3, tz: "Europe/Berlin" }; };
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

describe("Alle Hände an Deck: Momente, Danke, Rückblick", () => {
  const bell = (id: number) => sql.prepare("select body from notifications where user_id = ? and kind = 'care' order by id desc").all(id).map((r) => (r as { body: string }).body);
  const agreed = async () => {
    sql.exec("delete from care_people; delete from care_areas; delete from care_views; delete from notifications; delete from notes");
    as(1); await A.startCareRound(fd({ key: "essen" }));
    const id = state().areas[0].id;
    for (const u of [1, 2]) { as(u); await A.saveCareView(id, v("1", 60, "2", 60)); await A.finishCareView(""); }
    await A.acceptCareSame();
    return id;
  };
  it("Dankestexte passen in einen Zettel, auch bei langen Namen", () => {
    expect([...thanksForMoment("x".repeat(MOMENT_MAX)), ...thanksForArea("x".repeat(60), { think: true, do: true })].filter((t) => t.length > 140)).toEqual([]);
  });
  it("meldet Momente nur dem, der gesehen wurde, und bedankt sich über die Familienpost", async () => {
    await agreed();
    sql.exec("delete from notifications");
    as(1);
    await A.addCareMoment(fd({ forId: "1", text: "selbst" }));
    expect(bell(2)).toEqual([]);
    await A.addCareMoment(fd({ forId: "2", text: "  dreimal \n nachts auf " }));
    expect(bell(2)).toEqual(["Mia hat gesehen, was du getan hast."]);
    expect(await A.addCareMoment(fd({ forId: "3", text: "Kind" }))).toHaveProperty("error");
    const [m] = C.careMomentsOf(1, [1, 2]);
    expect(m.text).toBe("dreimal nachts auf");
    expect(await A.thankCare(fd({ toId: "1", text: "an mich" }))).toHaveProperty("error");
    expect(await A.thankCare(fd({ toId: "2", text: "Danke!", momentId: String(m.id) }))).toEqual({ ok: true });
    expect(C.careMomentsOf(1, [1, 2])[0].thankedBy).toBe("1");
    expect(sql.prepare("select from_id f, to_id t, text from notes").all()).toEqual([{ f: 1, t: 2, text: "Danke!" }]);
    as(1, true); expect(await A.addCareMoment(fd({ forId: "2", text: "Wand" }))).toHaveProperty("error");
    as(2); expect(await A.deleteCareMoment(m.id)).toEqual({ ok: true });
    expect(C.careMomentsOf(1, [1, 2])).toHaveLength(1);
  });
  it("hält den Rückblick verdeckt, bis beide geantwortet haben", async () => {
    const id = await agreed(), { monthOf } = await import("@/lib/care-core"), { nowIn } = await import("@/lib/dates");
    const month = monthOf(nowIn("Europe/Berlin").date), review = (me: number) => C.careReviewOf(1, state().people, me, month);
    as(1);
    await A.saveCareReview(fd({ seen: "Geheim", areaId: String(id) }));
    expect(review(2)).toMatchObject({ mine: null, all: [], missing: [2] });
    expect(JSON.stringify(review(2))).not.toContain("Geheim");
    await A.saveCareReview(fd({ seen: "Geheim 2" })); // ändern geht bis zum Aufdecken
    as(2);
    await A.saveCareReview(fd({ much: "Wäsche" }));
    expect(review(1).all.map((r) => [r.seen, r.much])).toEqual([["Geheim 2", ""], ["", "Wäsche"]]);
    expect(await A.saveCareReview(fd({ much: "anders" }))).toHaveProperty("error");
    sql.exec("update care_reviews set month = '2020-01'; insert into care_reviews (family_id, month, user_id, seen, created_at) values (1, '2020-02', 1, 'nie aufgedeckt', 0)");
    expect(review(2).past.map((p) => p.month)).toEqual(["2020-01"]);
  });
  it("erinnert am ersten Sonntag ab 19 Uhr, nur wenn gewünscht und wer noch fehlt", async () => {
    await agreed();
    expect([reviewReminderDue("2027-01-03", 7, 1140), reviewReminderDue("2027-01-03", 7, 1139), reviewReminderDue("2027-01-10", 7, 1200), reviewReminderDue("2027-01-04", 1, 1200)]).toEqual([true, false, false, false]);
    const due = () => C.reviewReminders(1, ctx.people, "2027-01-03", 1140).map((r) => r.userId);
    expect(due()).toEqual([]);
    await A.setCareReminder(true);
    expect(due()).toEqual([1, 2]);
    sql.exec("insert into care_reviews (family_id, month, user_id, created_at) values (1, '2027-01', 1, 0)");
    expect(due()).toEqual([2]);
  });
  it("lässt keinen Text in den Verlauf", () => {
    expect(JSON.stringify([sql.prepare("select * from audit_activity").all(), sql.prepare("select * from audit_change").all()])).not.toMatch(/Geheim|nachts auf|Danke!|care_/);
  });
});
