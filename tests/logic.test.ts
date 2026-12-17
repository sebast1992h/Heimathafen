import { describe, expect, it } from "vitest";
import { addDays, addMonths, isoWeek, isoWeekday, monthGrid, monthLabel, weekStart } from "../src/lib/dates";
import { choreActiveOn, layoutDay, occursOn } from "../src/lib/rules";

describe("dates", () => {
  it("findet Montag und KW", () => {
    expect(weekStart("2026-12-15")).toBe("2026-12-14");
    expect(isoWeekday("2026-12-20")).toBe(7);
    expect(isoWeek("2026-12-15")).toBe(51);
    expect(isoWeek("2027-01-01")).toBe(53);
  });
  it("rechnet über Monats- und Jahresgrenzen", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
  });
});

describe("occursOn", () => {
  const base = { date: "2026-12-14", endDate: null };
  it("einmalig und mehrtägig", () => {
    expect(occursOn({ ...base, repeat: "none" }, "2026-12-14")).toBe(true);
    expect(occursOn({ ...base, repeat: "none" }, "2026-12-15")).toBe(false);
    expect(occursOn({ date: "2026-12-14", endDate: "2026-12-16", repeat: "none" }, "2026-12-16")).toBe(true);
  });
  it("Wiederholungen beginnen nie vor dem Startdatum", () => {
    expect(occursOn({ ...base, repeat: "weekly" }, "2026-12-07")).toBe(false);
    expect(occursOn({ ...base, repeat: "weekly" }, "2026-12-21")).toBe(true);
    expect(occursOn({ ...base, repeat: "weekly" }, "2026-12-22")).toBe(false);
    expect(occursOn({ ...base, repeat: "monthly" }, "2027-02-14")).toBe(true);
    expect(occursOn({ ...base, repeat: "yearly" }, "2027-12-14")).toBe(true);
  });
});

describe("Aufgaben und Layout", () => {
  it("Wochentage der Aufgabe", () => {
    const c = { days: "1,3", startsOn: "2026-12-01" };
    expect(choreActiveOn(c, "2026-12-14")).toBe(true); // Montag
    expect(choreActiveOn(c, "2026-12-15")).toBe(false);
    expect(choreActiveOn({ days: "", startsOn: "2026-12-16" }, "2026-12-15")).toBe(false);
  });
  it("einmalige Aufgaben gelten nur an ihrem Tag", () => {
    const c = { days: "", startsOn: "2026-12-17", onceDate: "2026-12-17" };
    expect(choreActiveOn(c, "2026-12-17")).toBe(true);
    expect(choreActiveOn(c, "2026-12-16")).toBe(false);
    expect(choreActiveOn(c, "2026-12-18")).toBe(false);
  });
  it("überlappende Termine bekommen eigene Spuren", () => {
    const r = layoutDay([{ s: 60, e: 120 }, { s: 90, e: 150 }, { s: 200, e: 230 }]);
    expect(r.map((x) => [x.lane, x.lanes])).toEqual([[0, 2], [1, 2], [0, 1]]);
  });
});

describe("Monatsansicht", () => {
  it("rechnet Monate und beschriftet sie", () => {
    expect(addMonths("2026-12-16", 1)).toBe("2027-01-01");
    expect(addMonths("2026-01-31", -1)).toBe("2025-12-01");
    expect(addMonths("2026-03-15", 0)).toBe("2026-03-01");
    expect(monthLabel("2026-12-16")).toBe("Dezember 2026");
  });
  it("baut das Raster aus ganzen Wochen", () => {
    const dec = monthGrid("2026-12-16");
    expect(dec.length).toBe(5);
    expect(dec[0][0]).toBe("2026-11-30");
    expect(dec[4][6]).toBe("2027-01-03");
    expect(monthGrid("2027-02-10").length).toBe(4); // 1.2.2027 ist ein Montag, 28 Tage
    expect(monthGrid("2026-08-10").length).toBe(6); // 1.8.2026 ist ein Samstag
  });
});
