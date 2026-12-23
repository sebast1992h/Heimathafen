import { describe, expect, it } from "vitest";
import { guessCategory } from "../src/lib/categories";
import { planCopy, weekShift, type MealRow } from "../src/lib/meal-copy";
import { buildGoogleEvent, composeTitle } from "../src/lib/gcal-write";
import { parseTitle } from "../src/lib/prefix";

describe("Kategorien erraten", () => {
  const g = guessCategory;
  it("erkennt typische Einkäufe", () => {
    expect(g("Milch")).toBe("milch"); expect(g("Eier")).toBe("milch"); expect(g("Gouda")).toBe("milch");
    expect(g("Bananen")).toBe("obst"); expect(g("Zwiebeln")).toBe("obst"); expect(g("Süßkartoffel")).toBe("obst");
    expect(g("Vollkornbrot")).toBe("brot"); expect(g("Brötchen")).toBe("brot");
    expect(g("Hähnchenbrust")).toBe("fleisch"); expect(g("Lachsfilet")).toBe("fleisch");
    expect(g("Spaghetti")).toBe("vorrat"); expect(g("Reis")).toBe("vorrat"); expect(g("Mehl")).toBe("vorrat");
    expect(g("Olivenöl")).toBe("gewuerz"); expect(g("Salz")).toBe("gewuerz");
    expect(g("Tiefkühlerbsen")).toBe("tiefkuehl"); expect(g("Eis")).toBe("tiefkuehl");
    expect(g("Orangensaft")).toBe("getraenke"); expect(g("Mineralwasser")).toBe("getraenke");
    expect(g("Schokolade")).toBe("snacks"); expect(g("Chips")).toBe("snacks");
    expect(g("Spülmittel")).toBe("haushalt"); expect(g("Toilettenpapier")).toBe("haushalt");
  });
  it("Spezielles schlägt Allgemeines", () => {
    expect(g("Tomatenmark")).toBe("vorrat"); expect(g("Tomaten")).toBe("obst");
    expect(g("Erdnussbutter")).toBe("vorrat"); expect(g("Butter")).toBe("milch");
    expect(g("Kokosmilch")).toBe("vorrat"); expect(g("Paprikapulver")).toBe("gewuerz"); expect(g("Paprika")).toBe("obst");
  });
  it("Unbekanntes bleibt offen", () => {
    expect(g("Geschenk für Oma")).toBeNull(); expect(g("")).toBeNull();
  });
});

describe("Mahlzeiten kopieren", () => {
  const m = (date: string, slot: string, title = "X"): MealRow => ({ date, slot, recipeId: 1, title, emoji: null, leftover: false, course: "Hauptgericht" });
  it("kopiert einen Tag auf ein Ziel und überspringt Belegtes", () => {
    const src = [m("2026-12-14", "lunch"), m("2026-12-14", "dinner")];
    const p = planCopy(src, (x) => ({ date: "2026-12-16", slot: x.slot }), [{ date: "2026-12-16", slot: "lunch" }], false);
    expect(p.insert.map((x) => [x.date, x.slot])).toEqual([["2026-12-16", "dinner"]]);
    expect(p.skipped).toBe(1);
  });
  it("überschreibt auf Wunsch", () => {
    const p = planCopy([m("2026-12-14", "lunch")], (x) => ({ date: "2026-12-16", slot: x.slot }), [{ date: "2026-12-16", slot: "lunch" }], true);
    expect(p.insert).toHaveLength(1); expect(p.replaced).toBe(1); expect(p.skipped).toBe(0);
  });
  it("verschiebt eine ganze Woche", () => {
    const shift = weekShift("2026-12-16", "2027-01-05"); // Mi. -> Woche ab Mo. 4.1.2027
    expect(shift("2026-12-14")).toBe("2027-01-04");
    expect(shift("2026-12-20")).toBe("2027-01-10");
  });
});

describe("Schreiben nach Google", () => {
  it("setzt Namen vor den Titel, so dass sie wieder erkannt werden", () => {
    expect(composeTitle("Einkaufen gehen", ["Papa"], "family")).toBe("Papa: Einkaufen gehen");
    expect(composeTitle("Elternabend", ["Mama", "Papa"], "family")).toBe("Mama und Papa: Elternabend");
    expect(composeTitle("Ausflug", ["Mama", "Papa", "Paul"], "family")).toBe("Mama, Papa und Paul: Ausflug");
    expect(composeTitle("Grillen", [], "family")).toBe("Grillen");
    expect(composeTitle("Yoga", ["Mama"], "person")).toBe("Yoga");
    const people = [{ id: 1, name: "Mama" }, { id: 2, name: "Papa" }, { id: 3, name: "Paul" }];
    expect(parseTitle(composeTitle("Ausflug", ["Mama", "Papa", "Paul"], "family"), people).personIds).toEqual([1, 2, 3]);
  });
  it("baut Termine für Google", () => {
    const timed = buildGoogleEvent({ title: "Yoga", date: "2026-12-16", startTime: "09:00", endTime: "10:00", allDay: false, repeat: "weekly", location: "Halle" }, "Europe/Berlin");
    expect(timed).toEqual({ summary: "Yoga", start: { dateTime: "2026-12-16T09:00:00", timeZone: "Europe/Berlin" }, end: { dateTime: "2026-12-16T10:00:00", timeZone: "Europe/Berlin" }, location: "Halle", recurrence: ["RRULE:FREQ=WEEKLY"] });
    const day = buildGoogleEvent({ title: "Urlaub", date: "2026-12-20", endDate: "2026-12-22", allDay: true, repeat: "none" }, "Europe/Berlin");
    expect(day).toMatchObject({ start: { date: "2026-12-20" }, end: { date: "2026-12-23" } }); // Ende exklusiv
    expect(day).not.toHaveProperty("recurrence");
  });
  it("Änderung eines Vorkommens: keine Wiederholung, Ort wird geleert", () => {
    const p = buildGoogleEvent({ title: "Yoga", date: "2026-12-16", startTime: "09:00", endTime: "10:00", allDay: false, repeat: "weekly" }, "Europe/Berlin", { patch: true });
    expect(p).not.toHaveProperty("recurrence"); expect(p.location).toBe("");
  });
});
