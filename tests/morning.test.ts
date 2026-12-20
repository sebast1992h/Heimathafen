import { describe, expect, it } from "vitest";
import { clothingHint, inMorning, packItems, parseBring, weatherInfo } from "../src/lib/morning-core";
import { parseForecast } from "../src/lib/weather";

describe("Packliste", () => {
  it("trennt, kürzt, entfernt Doppelte", () => {
    expect(parseBring(" Sportbeutel, flöte ;  sportbeutel\nHeft  A4 ,, ")).toEqual(["Sportbeutel", "flöte", "Heft A4"]);
    expect(parseBring(null)).toEqual([]);
  });
  it("fasst die Stunden eines Tages in Reihenfolge zusammen", () => {
    const l = [
      { startTime: "09:00", bring: "Flöte, Heft" },
      { startTime: "08:00", bring: "Sportbeutel, heft" },
      { startTime: "10:00", bring: null },
    ];
    expect(packItems(l)).toEqual(["Sportbeutel", "heft", "Flöte"]);
  });
});

describe("Zeitfenster", () => {
  const s = { on: true, start: "06:00", end: "08:30", weekend: false };
  it("Mo–Fr innerhalb, Ende exklusiv", () => {
    expect(inMorning(s, 1, 6 * 60)).toBe(true);
    expect(inMorning(s, 5, 8 * 60 + 29)).toBe(true);
    expect(inMorning(s, 3, 8 * 60 + 30)).toBe(false);
    expect(inMorning(s, 3, 5 * 60 + 59)).toBe(false);
  });
  it("Wochenende nur wenn erlaubt, aus bedeutet aus", () => {
    expect(inMorning(s, 6, 7 * 60)).toBe(false);
    expect(inMorning({ ...s, weekend: true }, 7, 7 * 60)).toBe(true);
    expect(inMorning({ ...s, on: false }, 2, 7 * 60)).toBe(false);
  });
});

describe("Wetter", () => {
  it("liest die Open-Meteo-Antwort", () => {
    const w = parseForecast({ current: { temperature_2m: 3.6, weather_code: 61 }, daily: { temperature_2m_max: [5.2], temperature_2m_min: [-0.4], precipitation_probability_max: [80], weather_code: [61] } });
    expect(w).toEqual({ temp: 4, code: 61, max: 5, min: -0, rain: 80 });
    expect(parseForecast({})).toBeNull();
    expect(parseForecast({ current: { temperature_2m: 1 }, daily: {} })).toBeNull();
  });
  it("Kleidung und Wettertext", () => {
    expect(clothingHint({ temp: 2, code: 3, max: 3, min: -2, rain: 10 })).toBe("Winterjacke, Mütze und Handschuhe");
    expect(clothingHint({ temp: 12, code: 61, max: 14, min: 8, rain: 90 })).toBe("Übergangsjacke, Regenjacke und Gummistiefel");
    expect(clothingHint({ temp: 0, code: 73, max: 1, min: -3, rain: 70 })).toBe("Schneehose und Handschuhe");
    expect(clothingHint({ temp: 28, code: 0, max: 30, min: 18, rain: 0 })).toContain("Sonnencreme");
    expect(weatherInfo(95).text).toBe("Gewitter");
  });
});

import { parseSchoolHolidays } from "../src/lib/school-holidays";
describe("Schulferien-Antwort", () => {
  it("liest deutsche Namen, ignoriert Kaputtes", () => {
    const r = parseSchoolHolidays([
      { id: "a", startDate: "2026-12-23", endDate: "2027-01-02", name: [{ language: "EN", text: "Christmas" }, { language: "DE", text: "Weihnachtsferien" }] },
      { startDate: "2027-03-01", endDate: "2027-02-01", name: [{ language: "DE", text: "Falsch" }] },
      { startDate: "x", endDate: "2027-02-01", name: [{ language: "DE", text: "Kaputt" }] },
      { startDate: "2027-04-01", endDate: "2027-04-09", name: [] },
    ]);
    expect(r).toEqual([{ name: "Weihnachtsferien", startDate: "2026-12-23", endDate: "2027-01-02" }]);
    expect(parseSchoolHolidays({})).toEqual([]);
  });
});
