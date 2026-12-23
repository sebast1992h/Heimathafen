import { describe, expect, it } from "vitest";
import { announcement } from "../src/lib/overview-core";

describe("Durchsage", () => {
  it("fasst Schule, Termine, Essen und Abreise zusammen", () => {
    expect(announcement({
      wochentag: "Montag", abreise: ["Ostsee"],
      personen: [{ name: "Mia", schule: { beginn: "08:00", tasche: ["Sportbeutel", "Heft"] } }, { name: "Tom", schule: { beginn: null, tasche: [] } }],
      termine: [{ titel: "Zahnarzt", von: "15:00", personen: ["Mia"] }],
      essen: [{ mahlzeit: "abend", gerichte: ["Suppe", "Brot"] }],
    })).toBe("Guten Morgen! Heute ist Montag. Heute geht es los: Ostsee. Mia hat ab 08:00 Uhr Schule und braucht Sportbeutel und Heft. Termine: Zahnarzt um 15:00 Uhr für Mia. Zum Abendessen gibt es Suppe und Brot.");
  });
  it("bleibt kurz, wenn nichts ansteht", () => {
    expect(announcement({ wochentag: "Sonntag", abreise: [], personen: [], termine: [], essen: [] })).toBe("Guten Morgen! Heute ist Sonntag.");
  });
});
