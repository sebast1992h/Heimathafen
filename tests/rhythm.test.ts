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
  it("alle N Tage zählt ab dem Beginn, ohne Wochentage", () => {
    const c = { ...base, repeatUnit: "day", repeatEvery: 3 };
    expect(nextDates(c, "2026-12-28", 4)).toEqual(["2026-12-28", "2026-12-31", "2027-01-03", "2027-01-06"]);
    expect(missedSince(c, "2027-01-02", "2026-12-28")).toBe("2026-12-31");
    expect(missedSince(c, "2027-01-02", "2026-12-31")).toBeNull();
    expect(repeatLabel("", null, null, c)).toBe("Alle 3 Tage");
  });
  it("jede Woche bleibt wie bisher", () => {
    expect(choreActiveOn({ days: "", startsOn: "2026-12-01" }, "2026-12-28")).toBe(true);
    expect(missedSince({ days: "1", startsOn: "2026-12-01" }, "2026-12-29", null, "2026-12-29")).toBeNull(); // nichts von vor dem Update
    expect(missedSince({ days: "1", startsOn: "2026-12-01" }, "2026-12-30", null, "2026-12-27")).toBe("2026-12-28");
  });
  it("was am nächsten Tag ohnehin ansteht, wird nicht überfällig", () => {
    const daily = { days: "", startsOn: "2026-12-01" }, school = { days: "1,2,3,4,5", startsOn: "2026-12-01" };
    expect(missedSince(daily, "2027-01-04")).toBeNull();
    expect(missedSince({ days: "1,2,3,4,5,6,7", startsOn: "2026-12-01" }, "2027-01-04")).toBeNull();
    expect(missedSince(school, "2026-12-31", "2026-12-28")).toBeNull(); // Di und Mi: es steht ja wieder an
    expect(missedSince(school, "2027-01-02", "2026-12-28")).toBe("2027-01-01"); // Freitag: Samstag steht es nicht an
    expect(missedSince(school, "2027-01-03", "2026-12-31")).toBe("2027-01-01"); // bleibt übers Wochenende
    expect(missedSince(school, "2027-01-04", "2026-12-31")).toBeNull(); // Montag: steht regulär an
    expect(missedSince({ days: "5", startsOn: "2026-12-01" }, "2027-01-08", "2026-12-25")).toBe("2027-01-01"); // nur freitags: wie bisher
    expect(missedSince(school, "2027-01-04", "2027-01-01")).toBeNull();
  });
  it("verpasste Termine nur bei größerem Abstand und nichts von früher", () => {
    const c = { ...month("day:1"), startsOn: "2026-01-01", repeatSince: "2026-12-28" };
    expect(missedSince(c, "2026-12-29")).toBeNull();
    expect(missedSince(c, "2027-01-03")).toBe("2027-01-01");
    expect(missedSince(c, "2027-02-15")).toBe("2027-01-01"); // bleibt stehen, mehrere zählen als einer
    expect(missedSince(c, "2027-02-15", "2027-01-02")).toBe("2027-02-01"); // seit dem Erledigen
  });
  it("Abwechseln erst nach Erledigung", () => {
    const c = { assigneeId: null, rotateIds: "2,3,4" };
    const done = (date: string, userId: number) => ({ date, userId });
    expect(resolveAssignee(c, "2026-12-29", [])).toBe(2);
    expect(resolveAssignee(c, "2027-03-01", [])).toBe(2); // nichts erledigt: bleibt
    const h = { ...c, history: [done("2026-12-28", 2), done("2026-12-30", 3)] };
    expect(resolveAssignee(h, "2026-12-29", [])).toBe(3);
    expect(resolveAssignee(h, "2026-12-28", [])).toBe(2); // Rückschau
    expect(resolveAssignee(h, "2027-01-05", [])).toBe(4);
  });
  it("Abwesende werden übersprungen, auch ohne Tier", () => {
    const c = { assigneeId: null, rotateIds: "2,3,4" };
    const away = (userId: number, substituteId: number | null = null) => ({ userId, substituteId, fromDate: "2026-12-01", toDate: "2027-01-31" });
    expect(resolveAssignee(c, "2026-12-29", [away(2)])).toBe(3);
    expect(resolveAssignee({ ...c, history: [{ date: "2026-12-29", userId: 3 }] }, "2026-12-30", [away(2)])).toBe(4);
    expect(resolveAssignee(c, "2026-12-29", [away(2), away(3), away(4)])).toBe(2);
    // feste Person: Vertretung nur bei Tieraufgaben
    expect(resolveAssignee({ assigneeId: 2, petId: 1 }, "2026-12-29", [away(2, 4)])).toBe(4);
    expect(resolveAssignee({ assigneeId: 2 }, "2026-12-29", [away(2, 4)])).toBe(2);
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
    expect(parseRhythm(fd({ rhythm: "custom", unit: "day", every: "10" }), "2026-12-28")).toEqual({ repeatUnit: "day", repeatEvery: 10, monthRule: "", from: "2026-12-28" });
    expect(parseRhythm(fd({ rhythm: "custom", unit: "day", every: "1" }), "2026-12-28")).toBeNull();
    expect(parseRhythm(fd({ rhythm: "custom", unit: "day", every: "400" }), "2026-12-28")).toMatch(/1 bis 365 Tage/);
  });
});
