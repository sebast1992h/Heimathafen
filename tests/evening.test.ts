import { describe, expect, it } from "vitest";
import { inEvening, openPoints } from "../src/lib/evening-core";

describe("Bereit für morgen?", () => {
  const s = { on: true, start: "18:00", end: "20:00", weekend: false };
  it("richtet sich nach dem Wochentag von morgen", () => {
    const at = (wd: number, h: number, x = s) => inEvening(x, wd, h * 60);
    expect([1, 2, 3, 4, 5, 6, 7].map((d) => at(d, 19))).toEqual([true, true, true, true, false, false, true]);
    expect([at(5, 19, { ...s, weekend: true }), at(6, 19, { ...s, weekend: true })]).toEqual([true, true]);
    expect([at(1, 17), at(1, 18), at(1, 20)]).toEqual([false, true, false]);
    expect(at(1, 19, { ...s, on: false })).toBe(false);
  });
  it("nennt nur, was fehlt", () => {
    expect(openPoints({ packs: 0, tasks: 0, doses: 0, meal: false, trips: 0 })).toEqual([]);
    expect(openPoints({ packs: 1, tasks: 3, doses: 1, meal: true, trips: 1 })).toEqual(["🎒 1 Tasche packen", "🧳 1 Packliste", "📋 3 Aufgaben", "💊 1 Medikament", "🍽️ Essen planen"]);
  });
});
