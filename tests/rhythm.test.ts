import { describe, expect, it } from "vitest";
import { choreActiveOn, missedSince, nextDates, repeatLabel } from "../src/lib/rules";
import { resolveAssignee } from "../src/lib/pet-core";
import { parseRhythm } from "../src/lib/rhythm";

const base = { days: "", startsOn: "2026-12-28", repeatUnit: "week", repeatEvery: 1, monthRule: "" }; // Montag
const month = (monthRule: string, repeatEvery = 1, startsOn = "2026-12-28") => ({ ...base, repeatUnit: "month", repeatEvery, monthRule, startsOn });

describe("Rhythmen", () => {
  it("alle 2 Wochen über den Jahreswechsel", () => {
    expect(nextDates({ ...base, repeatEvery: 2, days: "1" }, "2026-12-28", 3)).toEqual(["2026-12-28", "2027-01-11", "2027-01-25"]);
    // liegt der Wochentag vor „Ab wann“, zählt der erste passende Tag danach
    expect(nextDates({ ...base, repeatEvery: 2, days: "1", startsOn: "2026-12-30" }, "2026-12-30", 2)).toEqual(["2027-01-04", "2027-01-18"]);
    expect(nextDates({ ...base, repeatEvery: 3 }, "2026-12-28", 2)).toEqual(["2026-12-28", "2027-01-18"]); // ohne Wochentag: der von „Ab wann“
  });
  it("monatlich am Datum, am letzten Tag und am Wochentag", () => {
    expect(nextDates(month("day:31"), "2026-12-28", 3)).toEqual(["2026-12-31", "2027-01-31", "2027-02-28"]);
    expect(nextDates(month("day:last"), "2027-04-01", 1)).toEqual(["2027-04-30"]);
    expect(nextDates(month("nth:1:6"), "2026-12-28", 2)).toEqual(["2027-01-02", "2027-02-06"]);
    expect(nextDates(month("nth:-1:5"), "2026-12-28", 2)).toEqual(["2027-01-29", "2027-02-26"]);
  });
  it("vierteljährlich und jährlich beginnen beim nächsten passenden Tag", () => {
    expect(nextDates(month("day:1", 3), "2026-12-28", 3)).toEqual(["2027-01-01", "2027-04-01", "2027-07-01"]);
    expect(nextDates(month("day:5", 12), "2026-12-28", 2)).toEqual(["2027-01-05", "2028-01-05"]);
  });
  it("jede Woche bleibt wie bisher", () => {
    expect(choreActiveOn({ days: "", startsOn: "2026-12-01" }, "2026-12-28")).toBe(true);
    expect(missedSince({ days: "1", startsOn: "2026-12-01" }, "2026-12-29")).toBeNull();
  });
  it("verpasste Termine nur bei größerem Abstand und nichts von früher", () => {
    const c = { ...month("day:1"), startsOn: "2026-01-01", repeatSince: "2026-12-28" };
    expect(missedSince(c, "2026-12-29")).toBeNull();
    expect(missedSince(c, "2027-01-03")).toBe("2027-01-01");
    expect(missedSince(c, "2027-02-01")).toBeNull(); // der nächste Termin ist da
  });
  it("Abwechseln von Termin zu Termin", () => {
    const c = { ...base, repeatEvery: 2, days: "1", assigneeId: null, rotateIds: "2,3", petId: 1 };
    const who = nextDates(c, "2026-12-28", 4).map((d) => resolveAssignee(c, d, []));
    expect(who).toEqual([2, 3, 2, 3]);
    expect(resolveAssignee({ ...c, carriedSince: "2027-01-11" }, "2027-01-15", [])).toBe(3);
  });
  it("Beschriftung", () => {
    expect(repeatLabel("1", null, null, { ...base, repeatEvery: 2 })).toBe("Alle 2 Wochen · Mo");
    expect(repeatLabel("", null, null, month("nth:1:6"))).toBe("Monatlich am 1. Sa");
    expect(repeatLabel("", null, null, month("day:last", 3))).toBe("Alle 3 Monate am letzten Tag");
    expect(repeatLabel("", null, "2027-01-01", month("day:1"))).toBe("⏰ Überfällig seit 01.01.");
  });
  it("Formular", () => {
    const fd = (o: Record<string, string>) => { const f = new FormData(); Object.entries(o).forEach(([k, v]) => f.set(k, v)); return f; };
    expect(parseRhythm(fd({ rhythm: "w1" }), "2026-12-28")).toBeNull();
    expect(parseRhythm(fd({ rhythm: "m1", monthMode: "day", monthDay: "15" }), "2026-12-28")).toEqual({ repeatUnit: "month", repeatEvery: 1, monthRule: "day:15", from: "2026-12-28" });
    expect(parseRhythm(fd({ rhythm: "custom", unit: "week", every: "0" }), "2026-12-28")).toMatch(/1 bis 52/);
  });
});
