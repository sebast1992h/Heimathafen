import { describe, expect, it } from "vitest";
import { applyRules, dayHints, matches, wantedPacks, type PackRule } from "../src/lib/rule-core";
import type { CalItem } from "../src/lib/cal";

const item = (o: Partial<CalItem>): CalItem => ({ key: "l1", id: 1, readOnly: false, title: "Büro", rawTitle: null, emoji: null, personIds: [1], date: "2027-01-04", endDate: null, startTime: "08:00", endTime: "16:00", allDay: false, repeat: "none", location: null, source: null, ...o });
const rule: PackRule = { id: 7, keywords: "büro, Schwimmen", emoji: "🏢", colorKey: "sky", hint: "im Büro", personId: 2, packTitle: "Tasche packen", packDaysBefore: 1, packTime: "evening", packAssigneeId: null, packPoints: 0, packApproval: false };

describe("Terminregeln", () => {
  it("trifft nur ganze Wörter, ohne auf Groß und Klein zu achten", () => {
    expect(matches("Büro", "BÜRO Berlin")).toBe(true);
    expect(matches("Büro", "Bürobedarf kaufen")).toBe(false);
    expect(matches("Kita-Fest", "Kita-Fest (draußen)")).toBe(true);
    expect(matches("", "egal")).toBe(false);
  });
  it("setzt Symbol und Farbe, ein eigenes Symbol bleibt", () => {
    expect(applyRules([item({})], [rule])[0]).toMatchObject({ emoji: "🏢", mark: "sky" });
    expect(applyRules([item({ emoji: "☕" })], [rule])[0].emoji).toBe("☕");
  });
  it("zeigt den Tageshinweis mit Uhrzeit, ohne Person gilt die aus der Regel", () => {
    expect(dayHints(applyRules([item({ personIds: [] })], [rule]), "2027-01-04")).toEqual([{ emoji: "🏢", text: "im Büro", personId: 2, time: "08:00–16:00 Uhr" }]);
  });
  it("will die Pack-Aufgabe vor dem Termin und am Termintag, danach nicht mehr", () => {
    const want = (today: string) => wantedPacks([item({})], [rule], today);
    expect(want("2027-01-03")).toMatchObject([{ due: "2027-01-03", assigneeId: 1 }]);
    expect(want("2027-01-04")).toHaveLength(1);
    expect(want("2027-01-05")).toHaveLength(0);
  });
});
