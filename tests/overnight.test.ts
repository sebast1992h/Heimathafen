import { describe, expect, it } from "vitest";
import { daySpan, occursOn, overNight, startLabel } from "../src/lib/rules";

const ev = { date: "2026-12-31", endDate: "2027-01-01", repeat: "none" as const, allDay: false, startTime: "20:00", endTime: "01:30", skipDates: "" };

describe("Termin über Nacht", () => {
  it("läuft am ersten Tag bis 24 Uhr und am Folgetag ab 0 Uhr", () => {
    expect(overNight(ev)).toBe(true);
    expect(occursOn(ev, "2027-01-01")).toBe(true);
    expect(daySpan(ev, "2026-12-31")).toEqual({ from: "20:00", to: "24:00" });
    expect(daySpan(ev, "2027-01-01")).toEqual({ from: "00:00", to: "01:30" });
    expect(startLabel(ev, "2027-01-01")).toBe("bis 01:30");
  });
  it("lässt Termine am selben Tag unverändert", () => {
    const same = { ...ev, endDate: null, endTime: "22:00" };
    expect(daySpan(same, "2026-12-31")).toEqual({ from: "20:00", to: "22:00" });
    expect(startLabel(same, "2026-12-31")).toBe("20:00");
  });
});
