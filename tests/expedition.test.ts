import { describe, expect, it } from "vitest";
import { dueLabel, progressText, stats, taskState } from "../src/lib/expedition-core";

describe("Expeditionen", () => {
  it("Stand einer Aufgabe", () => {
    expect(taskState({ backlog: true })).toBe("backlog");
    expect(taskState({ backlog: false })).toBe("planned");
    expect(taskState({ backlog: false }, { status: "pending" })).toBe("pending");
    expect(taskState({ backlog: false }, { status: "approved" })).toBe("done");
  });
  it("Fortschritt zählt wartende Freigaben mit", () => {
    const s = stats(["done", "pending", "planned", "backlog"]);
    expect(s).toMatchObject({ total: 4, done: 1, pending: 1, planned: 1, backlog: 1, percent: 50, complete: false });
    expect(progressText(s)).toBe("2 von 4 geschafft");
  });
  it("leer und komplett", () => {
    expect(stats([]).percent).toBe(0); expect(stats([]).complete).toBe(false); expect(progressText(stats([]))).toBe("Noch keine Aufgaben");
    const c = stats(["done", "done"]); expect(c.complete).toBe(true); expect(c.percent).toBe(100); expect(progressText(c)).toMatch(/Geschafft/);
  });
  it("Wunschtermin", () => {
    expect(dueLabel(null, "2026-12-21", false)).toBeNull(); expect(dueLabel("2026-12-30", "2026-12-21", true)).toBeNull();
    expect(dueLabel("2026-12-20", "2026-12-21", false)).toMatch(/überschritten/); expect(dueLabel("2026-12-21", "2026-12-21", false)).toBe("Wunschtermin heute");
    expect(dueLabel("2026-12-31", "2026-12-21", false)).toBe("Wunschtermin in 10 Tagen");
  });
});
