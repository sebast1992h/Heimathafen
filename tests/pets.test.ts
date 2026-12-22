import { describe, expect, it } from "vitest";
import { ageText, applyAssignees, foodLeft, fmtEuro, parseEuro, parseKg, parseTimes, planFoodReminders, planHealthReminders, planMedReminders, resolveAssignee, weekNo, dueText, medActiveOn } from "../src/lib/pet-core";
import { toMin } from "../src/lib/dates";

describe("Zuständigkeit", () => {
  it("fest ohne Wechsel und ohne Abwesenheit", () => {
    expect(resolveAssignee({ assigneeId: 2, petId: 1 }, "2026-12-21", [])).toBe(2);
    expect(resolveAssignee({ assigneeId: null, petId: 1 }, "2026-12-21", [])).toBeNull();
  });
  it("wechselt wöchentlich, Montag als Wochenanfang", () => {
    const c = { assigneeId: null, rotateIds: "2,3", petId: 1 };
    const mon = resolveAssignee(c, "2026-12-21", []), sun = resolveAssignee(c, "2026-12-27", []), next = resolveAssignee(c, "2026-12-28", []);
    expect(sun).toBe(mon); expect(next).not.toBe(mon); expect([mon, next].sort()).toEqual([2, 3]);
    expect(weekNo("2026-12-28")).toBe(weekNo("2026-12-21") + 1);
  });
  it("Vertretung bei Abwesenheit nur für Tieraufgaben", () => {
    const abs = [{ userId: 2, fromDate: "2026-12-20", toDate: "2026-12-24", substituteId: 3 }];
    expect(resolveAssignee({ assigneeId: 2, petId: 1 }, "2026-12-22", abs)).toBe(3);
    expect(resolveAssignee({ assigneeId: 2, petId: 1 }, "2026-12-25", abs)).toBe(2);
    expect(resolveAssignee({ assigneeId: 2, petId: null }, "2026-12-22", abs)).toBe(2);
    expect(resolveAssignee({ assigneeId: 2, petId: 1 }, "2026-12-22", [{ ...abs[0], substituteId: null }])).toBe(2);
    expect(applyAssignees([{ assigneeId: 2, petId: 1 }, { assigneeId: 4, petId: 1 }], "2026-12-22", abs).map((c) => c.assigneeId)).toEqual([3, 4]);
  });
});

describe("Futter, Termine, Zahlen", () => {
  it("Futtervorrat", () => {
    expect(foodLeft({ foodStartedOn: "2026-12-01", foodDays: 30 }, "2026-12-21")).toBe(10);
    expect(foodLeft({ foodStartedOn: "2026-12-01", foodDays: 10 }, "2026-12-21")).toBe(-10);
    expect(foodLeft({ foodStartedOn: null, foodDays: 10 }, "2026-12-21")).toBeNull();
  });
  it("Fälligkeit als Text", () => {
    expect(dueText("2026-12-21", "2026-12-21")).toBe("heute fällig"); expect(dueText("2026-12-20", "2026-12-21")).toBe("seit 1 Tag überfällig");
    expect(dueText("2026-12-22", "2026-12-21")).toBe("morgen fällig"); expect(dueText("2026-12-31", "2026-12-21")).toBe("in 10 Tagen");
  });
  it("Euro und Kilogramm", () => {
    expect(parseEuro("12,50")).toBe(1250); expect(parseEuro("1.234,5 €")).toBe(123450); expect(parseEuro("7")).toBe(700); expect(parseEuro("abc")).toBeNull(); expect(parseEuro("-3")).toBeNull();
    expect(fmtEuro(1250)).toMatch(/12,50/); expect(parseKg("4,35 kg")).toBe(4350); expect(parseKg("0")).toBeNull(); expect(parseKg("x")).toBeNull();
  });
  it("Uhrzeiten und Medikamentenzeitraum", () => {
    expect(parseTimes("20:00, 08:00;08:00 25:00")).toEqual(["08:00", "20:00"]);
    expect(medActiveOn({ startsOn: "2026-12-10", endsOn: "2026-12-20", active: true }, "2026-12-20")).toBe(true);
    expect(medActiveOn({ startsOn: "2026-12-10", endsOn: "2026-12-20", active: true }, "2026-12-21")).toBe(false);
    expect(medActiveOn({ startsOn: "2026-12-10", endsOn: null, active: false }, "2026-12-21")).toBe(false);
  });
});

describe("Erinnerungen", () => {
  const h = (dueOn: string | null) => [{ id: 1, petName: "Bello", petEmoji: "🐶", title: "Impfung", dueOn }];
  it("Gesundheit in Stufen", () => {
    expect(planHealthReminders(h("2027-01-20"), [1], "2026-12-21")).toHaveLength(0);
    expect(planHealthReminders(h("2027-01-04"), [1, 2], "2026-12-21").map((p) => p.dedupeKey)).toEqual(["pethealth:1:2027-01-04:14", "pethealth:1:2027-01-04:14"]);
    expect(planHealthReminders(h("2026-12-23"), [1], "2026-12-21")[0].dedupeKey).toMatch(/:3$/);
    expect(planHealthReminders(h("2026-12-20"), [1], "2026-12-21")[0].body).toMatch(/Überfällig/);
    expect(planHealthReminders(h(null), [1], "2026-12-21")).toHaveLength(0);
  });
  it("Medikament nur wenn offen und zwischen Zeit und 2 Std danach", () => {
    const d = (given: boolean) => [{ petName: "Mia", petEmoji: "🐱", medId: 5, name: "Tablette", dose: "1/2", time: "08:00", given }];
    expect(planMedReminders(d(false), [1], "2026-12-21", toMin("07:59"), toMin)).toHaveLength(0);
    expect(planMedReminders(d(false), [1], "2026-12-21", toMin("08:10"), toMin)).toHaveLength(1);
    expect(planMedReminders(d(true), [1], "2026-12-21", toMin("08:10"), toMin)).toHaveLength(0);
    expect(planMedReminders(d(false), [1], "2026-12-21", toMin("10:00"), toMin)).toHaveLength(0);
  });
  it("Futter knapp", () => {
    const f = (left: number | null) => [{ id: 1, petName: "Bello", petEmoji: "🐶", foodStartedOn: "2026-12-01", left }];
    expect(planFoodReminders(f(6), [1])).toHaveLength(0); expect(planFoodReminders(f(5), [1])).toHaveLength(1); expect(planFoodReminders(f(null), [1])).toHaveLength(0);
  });
});

describe("Alter", () => {
  it("als Text", () => {
    expect(ageText("2020-12-22", "2026-12-21")).toBe("5 Jahre"); expect(ageText("2020-12-21", "2026-12-21")).toBe("6 Jahre");
    expect(ageText("2026-06-21", "2026-12-21")).toBe("6 Monate"); expect(ageText("2025-10-01", "2026-12-21")).toBe("1 Jahr 2 Mon.");
    expect(ageText("2026-12-01", "2026-12-21")).toBe("2 Wochen"); expect(ageText(null, "2026-12-21")).toBeNull(); expect(ageText("2027-01-01", "2026-12-21")).toBeNull();
  });
});
