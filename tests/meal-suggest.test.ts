import { describe, expect, it } from "vitest";
import { cleanOptions, cleanPrefs, conflict, DEFAULT_OPTIONS, DEFAULT_PREFS, freeCells, history, request, toSuggestions, tooSoon, type Cell, type Row } from "@/lib/meal-suggest";

const row = (title: string, date: string, extra: Partial<Row> = {}): Row => ({ title, date, slot: "dinner", recipeId: null, leftover: false, course: "Hauptgericht", ...extra });
const past = history([row("Lasagne", "2026-12-30", { recipeId: 1 }), row("lasagne", "2026-11-01"), row("Reste", "2026-12-31", { leftover: true }), row("Salat", "2026-12-31", { course: "Beilage" }), row("Müsli", "2026-12-31", { slot: "breakfast" })]);
const cells: Cell[] = [{ date: "2027-01-04", slot: "breakfast" }, { date: "2027-01-04", slot: "dinner" }, { date: "2027-01-05", slot: "dinner" }];
const s = (cell: string, title: string, ingredients: { name: string; amount: string }[] = []) => ({ cell, title, reason: "passt", ingredients });

describe("Essensvorschläge", () => {
  it("fasst den Verlauf je Gericht zusammen, ohne Reste und Beilagen", () => {
    expect(past.map((p) => [p.title, p.count])).toEqual([["Lasagne", 2], ["Müsli", 1]]);
    expect(past[0]).toMatchObject({ last: "2026-12-30", recipeId: 1 });
  });
  it("sperrt kürzlich Gegessenes, aber 0 Wochen sperrt nichts", () => {
    expect(tooSoon(past[0], "2027-01-05", 2)).toBe(true);
    expect(tooSoon(past[0], "2027-01-20", 2)).toBe(false);
    expect(tooSoon(past[0], "2027-01-05", 0)).toBe(false);
  });
  it("findet nur leere Felder", () => {
    expect(freeCells(["2027-01-05", "2027-01-04"], ["dinner", "breakfast"], [{ date: "2027-01-04", slot: "dinner" }])).toEqual([
      { date: "2027-01-04", slot: "breakfast" }, { date: "2027-01-05", slot: "breakfast" }, { date: "2027-01-05", slot: "dinner" },
    ]);
  });
  it("schickt Vorlieben mit und sperrt Namen nur fürs Mittag- und Abendessen", () => {
    const prefs = cleanPrefs({ diet: "vegan", allergies: "Erdnüsse", persons: "3" });
    const r = request(DEFAULT_OPTIONS, prefs, past, cells);
    expect(r.system).toContain("vegan");
    expect(r.system).toContain("Erdnüsse");
    expect(r.system).toContain("3 Personen");
    expect(JSON.parse(r.text).mittagsUndAbendsNichtWiederSoBald).toEqual(["Lasagne", "Müsli"]);
    expect(JSON.parse(request(DEFAULT_OPTIONS, prefs, past, [cells[0]]).text).mittagsUndAbendsNichtWiederSoBald).toBeUndefined();
  });
  it("übernimmt nur passende Vorschläge: Feld, nichts doppelt, nichts zu frisch", () => {
    const data = { suggestions: [s("1", "Müsli"), s("2", "Lasagne"), s("2", "Curry", [{ name: "Reis", amount: "300 g" }]), s("2", "Suppe"), s("3", "curry"), s("9", "Pizza")] };
    const out = toSuggestions(data, cells, past, [{ title: "Lasagne", recipeId: 1, ingredients: [] }], DEFAULT_OPTIONS, DEFAULT_PREFS);
    expect(out.map((x) => [x.date, x.slot, x.title, x.known])).toEqual([["2027-01-04", "breakfast", "Müsli", true], ["2027-01-04", "dinner", "Curry", false]]);
    expect(out[1].ingredients).toEqual([{ name: "Reis", spec: "300 g" }]);
  });
  it("gibt bei einem Feld bis zu drei verschiedene Ideen und lässt Gezeigtes weg", () => {
    const data = { suggestions: [s("1", "Curry"), s("1", "Curry"), s("1", "Suppe"), s("1", "Pizza"), s("1", "Risotto"), s("1", "Gulasch")] };
    const out = toSuggestions(data, [cells[1]], past, [], DEFAULT_OPTIONS, DEFAULT_PREFS, { choices: 3, exclude: ["Suppe"] });
    expect(out.map((x) => x.title)).toEqual(["Curry", "Pizza", "Risotto"]);
  });
  it("warnt, wenn Ausgeschlossenes auftaucht", () => {
    const prefs = cleanPrefs({ dislikes: "Pilze", allergies: "Erdnüsse" });
    expect(conflict("Pilzpfanne", [], prefs)).toContain("pilze");
    expect(conflict("Satay", [{ name: "Erdnussbutter", spec: "" }], cleanPrefs({ allergies: "Erdnuss" }))).toContain("erdnuss");
    expect(conflict("Reis", [], prefs)).toBe("");
  });
  it("hat schnelles Kochen nicht voreingestellt und merkt 1 bis 5 Ideen", () => {
    expect(cleanOptions({})).toMatchObject({ quickWeek: false, quickWeekend: false, ideas: 3 });
    expect(cleanOptions({ ideas: "5" }).ideas).toBe(5);
    expect(cleanOptions({ ideas: 9 }).ideas).toBe(3);
    expect(request(DEFAULT_OPTIONS, DEFAULT_PREFS, past, [cells[1]], { choices: 1 }).system).toContain("genau einen Vorschlag");
  });
  it("räumt Eingaben auf", () => {
    expect(cleanOptions({ slots: ["x"], creativity: "wild", gapWeeks: "4" })).toMatchObject({ slots: ["dinner"], creativity: "mischung", gapWeeks: 4 });
    expect(cleanPrefs({ diet: "fleisch", persons: -1 })).toMatchObject({ diet: "alles", persons: 0 });
  });
});

describe("Bewertungen und Wocheneinkauf", () => {
  const rated = [{ title: "Lasagne", recipeId: 1, ingredients: [], rating: -1 }, { title: "Curry", recipeId: 2, ingredients: [], rating: 1 }];
  it("schickt Beliebtes mit und schlägt nie vor, was nicht ankam", () => {
    const m = JSON.parse(request(DEFAULT_OPTIONS, DEFAULT_PREFS, past, cells, { recipes: rated }).text);
    expect(m.beliebteGerichte).toEqual(["Curry"]);
    expect(m.kamNichtAn).toEqual(["Lasagne"]);
    expect(m.verlauf.map((v: { gericht: string }) => v.gericht)).toEqual(["Müsli"]);
    const out = toSuggestions({ suggestions: [s("2", "Lasagne"), s("3", "Curry")] }, cells, past, rated, { ...DEFAULT_OPTIONS, gapWeeks: 0 }, DEFAULT_PREFS);
    expect(out.map((x) => x.title)).toEqual(["Curry"]);
  });
  it("addiert gleiche Einheiten und lässt früher Dazugekauftes abgewählt", async () => {
    const { addSpecs, planItems } = await import("@/lib/meal-shop");
    expect(addSpecs(["300 g", "200 g"])).toBe("500 g");
    expect(addSpecs(["1,5 l", "1 l"])).toBe("2,5 l");
    expect(addSpecs(["1", "2"])).toBe("3");
    expect(addSpecs(["300 g", "1 Dose", ""])).toBe("300 g + 1 Dose + etwas");
    expect(addSpecs(["2-3", "1"])).toBe("1 + 2-3");
    const items = planItems([
      { dish: "Curry", ingredients: [{ name: "Reis", spec: "300 g" }], extras: [], bought: [{ name: "Chips", spec: "" }] },
      { dish: "Pfanne", ingredients: [{ name: "reis", spec: "100 g" }], extras: [], bought: [] },
    ]);
    expect(items).toEqual([{ name: "Reis", spec: "400 g", dishes: ["Curry", "Pfanne"], on: true }, { name: "Chips", spec: "", dishes: ["Curry"], on: false }]);
  });
});
