import { describe, expect, it } from "vitest";
import { parseApiDone, pickChore } from "../src/lib/api-task-core";

const row = (assigneeId: number | null, timeOfDay = "day", done = false) => ({ assigneeId, timeOfDay, done });

describe("Abhaken über die Schnittstelle", () => {
  it("prüft die Angaben", () => {
    expect(parseApiDone({ titel: " Balu  füttern ", person: "", tageszeit: "" })).toEqual({ done: { title: "Balu füttern", person: null, timeOfDay: null } });
    expect("error" in parseApiDone({ titel: "" })).toBe(true);
    expect("error" in parseApiDone({ titel: "x", tageszeit: "nachts" })).toBe(true);
    expect("error" in parseApiDone({ titel: "x", schaetze: 5 })).toBe(true);
  });
  it("nimmt die eigene Aufgabe vor der allgemeinen", () => {
    expect(pickChore([row(null), row(2)], 2, null)).toEqual({ chore: row(2) });
    expect(pickChore([row(null)], 2, null)).toEqual({ chore: row(null) });
    expect(pickChore([row(3)], 2, null)).toEqual({ none: true });
  });
  it("rät nicht bei mehreren Personen oder Tageszeiten, auch wenn eine schon erledigt ist", () => {
    expect(pickChore([row(1), row(2)], null, null)).toEqual({ unclear: true });
    const zweimal = [row(1, "morning", true), row(1, "evening")];
    expect(pickChore(zweimal, 1, null)).toEqual({ unclear: true });
    expect(pickChore(zweimal, 1, "morning")).toEqual({ chore: zweimal[0] });
  });
  it("nimmt bei gleichen Aufgaben die offene", () => {
    const rows = [row(1, "day", true), row(1, "day")];
    expect(pickChore(rows, null, null)).toEqual({ chore: rows[1] });
  });
});
