import { describe, expect, it } from "vitest";
import { cleanCourse, sortDishes } from "../src/lib/courses";
import { planCopy, type MealRow } from "../src/lib/meal-copy";

describe("Gänge", () => {
  it("säubert die Eingabe", () => {
    expect(cleanCourse(undefined)).toBe("Hauptgericht");
    expect(cleanCourse("  dessert ")).toBe("Dessert");
    expect(cleanCourse("Bunter   Salat")).toBe("Bunter Salat");
    expect(cleanCourse("x".repeat(80))).toHaveLength(30);
  });
  it("sortiert in Essensreihenfolge, eigene vor dem Dessert", () => {
    const d = ["Dessert", "Salat", "Beilage", "Hauptgericht", "Vorspeise"].map((course, id) => ({ id, course }));
    expect(sortDishes(d).map((x) => x.course)).toEqual(["Vorspeise", "Hauptgericht", "Beilage", "Salat", "Dessert"]);
  });
  const m = (slot: string, title: string): MealRow => ({ date: "2026-12-14", slot, recipeId: null, title, emoji: null, leftover: false, course: "Beilage" });
  const src = [m("dinner", "a"), m("dinner", "b"), m("lunch", "c")];
  const to = (x: MealRow) => ({ date: "2026-12-16", slot: x.slot });
  it("kopiert eine Mahlzeit mit allen Gängen und zählt Mahlzeiten", () => {
    const p = planCopy(src, to, [], false);
    expect(p.insert.map((x) => x.title)).toEqual(["a", "b", "c"]);
    expect(p.copied).toBe(2);
    expect(p.clear).toEqual([]);
  });
  it("überspringt oder ersetzt belegte Mahlzeiten als Ganzes", () => {
    const busy = [{ date: "2026-12-16", slot: "dinner" }, { date: "2026-12-16", slot: "dinner" }];
    const keep = planCopy(src, to, busy, false);
    expect(keep.insert.map((x) => x.title)).toEqual(["c"]);
    expect(keep.skipped).toBe(1);
    const over = planCopy(src, to, busy, true);
    expect(over.insert).toHaveLength(3);
    expect(over.replaced).toBe(1);
    expect(over.clear).toEqual([{ date: "2026-12-16", slot: "dinner" }]);
  });
});
