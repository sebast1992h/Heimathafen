import { describe, expect, it } from "vitest";
import { dayLoad, fmtMinutes, moveBefore, parseIds, parseMinutes, sortBacklog } from "@/lib/backlog";
import { choreActiveOn } from "@/lib/rules";

const base = { assigneeId: 1, days: "", startsOn: "2026-01-01", onceDate: null as string | null, backlog: false, active: true, estimateMinutes: 30 };

describe("Backlog", () => {
  it("formatiert Minuten", () => {
    expect(fmtMinutes(45)).toBe("45 Min");
    expect(fmtMinutes(60)).toBe("1 Std");
    expect(fmtMinutes(135)).toBe("2 Std 15 Min");
  });
  it("liest Minuten robust", () => {
    expect(parseMinutes("")).toBeNull();
    expect(parseMinutes("0")).toBeNull();
    expect(parseMinutes("abc")).toBeNull();
    expect(parseMinutes("25")).toBe(25);
    expect(parseMinutes("99999")).toBe(1440);
    expect(parseIds("1,x,3,")).toEqual([1, 3]);
  });
  it("Backlog-Aufgaben gelten an keinem Tag, auch nicht als tägliche", () => {
    expect(choreActiveOn({ ...base, backlog: true }, "2026-12-21")).toBe(false);
    expect(choreActiveOn(base, "2026-12-21")).toBe(true);
  });
  it("summiert Zeit je Person und Tag", () => {
    const list = [
      base,
      { ...base, estimateMinutes: 15, onceDate: "2026-12-21" },
      { ...base, estimateMinutes: 15, onceDate: "2026-12-22" },
      { ...base, assigneeId: null, estimateMinutes: 10 },
      { ...base, assigneeId: 2, estimateMinutes: null },
      { ...base, backlog: true, estimateMinutes: 99 },
      { ...base, active: false, estimateMinutes: 99 },
    ];
    expect(dayLoad(list, "2026-12-21")).toEqual({ 1: 45, 0: 10 });
    expect(dayLoad(list, "2026-12-22")).toEqual({ 1: 45, 0: 10 });
    expect(dayLoad(list, "2026-12-23")).toEqual({ 1: 30, 0: 10 });
  });
  it("sortiert", () => {
    const l = [{ id: 1, title: "b", estimateMinutes: 30 }, { id: 2, title: "a", estimateMinutes: null }, { id: 3, title: "c", estimateMinutes: 5 }];
    expect(sortBacklog(l, "new").map((x) => x.id)).toEqual([3, 2, 1]);
    expect(sortBacklog(l, "short").map((x) => x.id)).toEqual([3, 1, 2]);
    expect(sortBacklog(l, "long").map((x) => x.id)).toEqual([1, 3, 2]);
    expect(sortBacklog(l, "title").map((x) => x.id)).toEqual([2, 1, 3]);
  });
  it("Reihenfolge: manuell sortieren und einfügen", () => {
    const l = [{ id: 1, title: "a", estimateMinutes: null, sortOrder: 2 }, { id: 2, title: "b", estimateMinutes: null, sortOrder: 1 }, { id: 3, title: "c", estimateMinutes: null, sortOrder: 1 }];
    expect(sortBacklog(l, "manual").map((x) => x.id)).toEqual([2, 3, 1]);
    expect(moveBefore([1, 2, 3, 4], 4, 2, false)).toEqual([1, 4, 2, 3]);
    expect(moveBefore([1, 2, 3, 4], 1, 3, true)).toEqual([2, 3, 1, 4]);
    expect(moveBefore([1, 2, 3], 2, 2, true)).toEqual([1, 2, 3]);
    expect(moveBefore([1, 2, 3], 2, 9, true)).toEqual([1, 2, 3]);
  });
});
