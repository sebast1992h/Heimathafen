import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { applyRules, dayHints, matches, wantedPacks, type PackRule } from "../src/lib/rule-core";
import { planEventReminders } from "../src/lib/reminders";
import type { CalItem } from "../src/lib/cal";

const item = (o: Partial<CalItem>): CalItem => ({ key: "l1", id: 1, readOnly: false, title: "Büro", rawTitle: null, emoji: null, personIds: [1], date: "2027-01-04", endDate: null, startTime: "08:00", endTime: "16:00", allDay: false, repeat: "none", location: null, source: null, ...o });
const task = { id: 0, title: "Tasche packen", after: false, days: 1, time: "evening" as const, assigneeId: null, points: 0, approval: false };
const rule: PackRule = { id: 7, keywords: "büro, Schwimmen", emoji: "🏢", colorKey: "sky", hint: "im Büro", personId: 2, tasks: [task] };

describe("Terminregeln", () => {
  it("trifft ganze Wörter, auf Wunsch auch Wortteile", () => {
    expect(matches("Büro", ["BÜRO Berlin"])).toBe(true);
    expect(matches("Büro", ["Bürotag"])).toBe(false);
    expect(matches("Büro", ["Bürotag"], true)).toBe(true);
    expect(matches("Kita-Fest", ["Kita-Fest (draußen)"])).toBe(true);
    expect(matches("", ["egal"])).toBe(false);
  });
  it("setzt Symbol und Farbe, ein eigenes Symbol bleibt", () => {
    expect(applyRules([item({})], [rule])[0]).toMatchObject({ emoji: "🏢", mark: "sky" });
    expect(applyRules([item({ emoji: "☕" })], [rule])[0].emoji).toBe("☕");
  });
  it("gilt auf Wunsch nur für bestimmte Personen, ohne Person am Termin dann gar nicht", () => {
    const r = { ...rule, onlyPersons: "2", noSchool: true };
    expect(applyRules([item({})], [r])[0].mark).toBeUndefined();
    expect(applyRules([item({ personIds: [] })], [r])[0].mark).toBeUndefined();
    expect(applyRules([item({ personIds: [1, 2] })], [r])[0]).toMatchObject({ offFor: [2], hints: [{ personIds: [2] }] });
  });
  it("zeigt den Tageshinweis mit Uhrzeit, ohne Person gilt die aus der Regel", () => {
    expect(dayHints(applyRules([item({ personIds: [] })], [rule]), "2027-01-04")).toEqual([{ emoji: "🏢", text: "im Büro", personId: 2, time: "08:00–16:00 Uhr" }]);
  });
  it("will die Aufgabe davor nur bis zum Termintag", () => {
    const want = (today: string) => wantedPacks([item({})], [rule], today);
    expect(want("2027-01-03")).toMatchObject([{ due: "2027-01-03", assigneeId: 1, key: "7:2027-01-04:büro:1" }]);
    expect(want("2027-01-04")).toHaveLength(1);
    expect(want("2027-01-05")).toHaveLength(0);
  });
  it("rechnet „danach“ ab dem letzten Tag und behält sie eine Weile", () => {
    const r = { ...rule, tasks: [{ ...task, id: 5, after: true, days: 1 }] };
    const e = item({ endDate: "2027-01-06", allDay: true });
    expect(wantedPacks([e], [r], "2027-01-07")).toMatchObject([{ due: "2027-01-07", key: "7.5a:2027-01-04:büro:1" }]);
    expect(wantedPacks([e], [r], "2027-01-20")).toHaveLength(1);
  });
  it("erinnert wie in der Regel gewählt", () => {
    const users = [{ id: 1, remEventMin: 0, role: "admin" }, { id: 2, remEventMin: 0, role: "child" }];
    const plan = (who: string, personIds: number[]) => planEventReminders(applyRules([item({ personIds })], [{ ...rule, remindMin: 60, remindWho: who }]), users, "2027-01-04", 0 + Date.UTC(2027, 0, 4, 7, 5) / 60000).map((p) => p.userId);
    expect(plan("event", [2])).toEqual([2]);
    expect(plan("parents", [2])).toEqual([1]);
    expect(plan("2", [1])).toEqual([2]);
  });
  it("übernimmt Pack-Aufgaben aus 0.23 in die Aufgabenliste", () => {
    const dir = path.join(__dirname, "..", "drizzle");
    const sql = (prefix: string) => fs.readFileSync(path.join(dir, fs.readdirSync(dir).find((f) => f.startsWith(prefix))!), "utf8").split("--> statement-breakpoint");
    const db = new Database(":memory:");
    db.exec("create table chores (id integer)");
    for (const p of ["0030_", "0031_"]) for (const s of sql(p)) db.exec(s);
    db.prepare("insert into event_rules (family_id, keywords, pack_title, pack_approval) values (1, 'Schwimmen', 'Packen', 1)").run();
    for (const s of sql("0032_")) db.exec(s);
    expect(JSON.parse((db.prepare("select tasks from event_rules").get() as { tasks: string }).tasks)).toEqual([{ id: 0, title: "Packen", after: false, days: 1, time: "evening", assigneeId: null, points: 0, approval: true }]);
  });
});
