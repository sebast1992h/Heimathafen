import { describe, expect, it } from "vitest";
import { parseApiTask } from "../src/lib/api-task-core";

const task = (b: unknown) => { const r = parseApiTask(b); if ("error" in r) throw new Error(r.error); return r.task; };

describe("Aufgabe über die Schnittstelle", () => {
  it("nutzt Vorgaben, wenn nur der Titel kommt", () => {
    expect(task({ titel: "  Wäsche   aufhängen " })).toEqual({ title: "Wäsche aufhängen", person: null, emoji: null, points: 1, timeOfDay: "day", needsApproval: true });
  });
  it("versteht Werte als Text und behandelt leere Felder als nicht angegeben", () => {
    expect(task({ titel: "x", person: "", emoji: "", schaetze: "3", tageszeit: "Abends", freigabe: "False" })).toMatchObject({ person: null, points: 3, timeOfDay: "evening", needsApproval: false });
  });
  it("lehnt Falsches mit Erklärung ab", () => {
    for (const b of [null, [], {}, { titel: 5 }, { titel: "x".repeat(101) }, { titel: "x", schaetze: -1 }, { titel: "x", schaetze: 1.5 }, { titel: "x", tageszeit: "nachts" }, { titel: "x", freigabe: "ja" }, { titel: "x", punkte: 2 }])
      expect(parseApiTask(b)).toHaveProperty("error");
  });
});
