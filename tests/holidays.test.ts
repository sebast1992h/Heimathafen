import { describe, expect, it } from "vitest";
import { easter, holidaysBetween, holidaysOf } from "@/lib/holidays";
import { weekDays } from "@/lib/dates";
import { layoutDay } from "@/lib/rules";

const names = (y: number, s: string) => holidaysOf(y, s).map((h) => `${h.date} ${h.name}`);

describe("Feiertage", () => {
  it("berechnet Ostern", () => {
    expect(easter(2024)).toBe("2024-03-31");
    expect(easter(2025)).toBe("2025-04-20");
    expect(easter(2026)).toBe("2026-04-05");
    expect(easter(2027)).toBe("2027-03-28");
  });
  it("Schleswig-Holstein 2026", () => {
    expect(names(2026, "SH")).toEqual([
      "2026-01-01 Neujahr", "2026-04-03 Karfreitag", "2026-04-06 Ostermontag", "2026-05-01 Tag der Arbeit",
      "2026-05-14 Christi Himmelfahrt", "2026-05-25 Pfingstmontag", "2026-10-03 Tag der Deutschen Einheit",
      "2026-10-31 Reformationstag", "2026-12-25 1. Weihnachtstag", "2026-12-26 2. Weihnachtstag",
    ]);
  });
  it("Reformationstag in SH erst ab 2018", () => {
    expect(names(2017, "SH").some((n) => n.includes("Reformationstag"))).toBe(false);
  });
  it("Landesspezifisches", () => {
    expect(names(2026, "BY")).toContain("2026-01-06 Heilige Drei Könige");
    expect(names(2026, "BY")).toContain("2026-06-04 Fronleichnam");
    expect(names(2026, "BY")).toContain("2026-11-01 Allerheiligen");
    expect(names(2026, "BY").some((n) => n.includes("Reformationstag"))).toBe(false);
    expect(names(2026, "SN")).toContain("2026-11-18 Buß- und Bettag");
    expect(names(2025, "SN")).toContain("2025-11-19 Buß- und Bettag");
    expect(names(2026, "BE")).toContain("2026-03-08 Internationaler Frauentag");
    expect(names(2026, "TH")).toContain("2026-09-20 Weltkindertag");
    expect(names(2026, "BB")).toContain("2026-04-05 Ostersonntag");
    expect(names(2026, "BB")).toContain("2026-05-24 Pfingstsonntag");
  });
  it("Zeitraum über den Jahreswechsel, unbekanntes Land fällt auf SH zurück", () => {
    expect(holidaysBetween("2026-12-24", "2027-01-02", "SH").map((h) => h.name)).toEqual(["1. Weihnachtstag", "2. Weihnachtstag", "Neujahr"]);
    expect(holidaysBetween("2026-12-24", "2026-12-24", "XX")).toEqual([]);
    expect(holidaysBetween("2026-10-31", "2026-10-31", "XX").length).toBe(1);
  });
});

describe("Wochenansicht", () => {
  it("Montag bis Sonntag oder rollierend", () => {
    expect(weekDays("2026-12-20", false)[0]).toBe("2026-12-14"); // 20.12.2026 ist ein Sonntag
    expect(weekDays("2026-12-20", true)).toEqual(["2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26"]);
  });
  it("rollierend mit Tagen zurück, immer 7 Tage", () => {
    expect(weekDays("2026-12-20", true, 2)).toEqual(["2026-12-18", "2026-12-19", "2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24"]);
    expect(weekDays("2026-12-20", true, 6)[6]).toBe("2026-12-20");
    expect(weekDays("2026-12-20", true, 6)).toHaveLength(7);
    expect(weekDays("2026-12-20", false, 3)[0]).toBe("2026-12-14"); // Kalenderwoche ignoriert die Einstellung
  });
  it("Überlappungen bekommen eine Gruppennummer", () => {
    const l = layoutDay([{ s: 60, e: 120 }, { s: 90, e: 150 }, { s: 300, e: 360 }]);
    expect(l.map((x) => [x.lane, x.lanes, x.cluster])).toEqual([[0, 2, 0], [1, 2, 0], [0, 1, 1]]);
  });
});
