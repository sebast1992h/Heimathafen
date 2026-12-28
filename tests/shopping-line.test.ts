import { describe, expect, it } from "vitest";
import { mergeItems, parseLine } from "@/lib/shopping-line";

describe("Einkaufszeile", () => {
  it("trennt bei Komma und Zeilenumbruch und erkennt Mengen", () => {
    expect(parseLine("Nudeln, 500 g Hackfleisch,Tomaten\n2x Milch; 500g Mehl")).toEqual([
      { name: "Nudeln", spec: "" }, { name: "Hackfleisch", spec: "500 g" }, { name: "Tomaten", spec: "" },
      { name: "Milch", spec: "2x" }, { name: "Mehl", spec: "500 g" },
    ]);
  });
  it("lässt Kommazahlen, Zahlennamen und Klammern ganz", () => {
    expect(parseLine("1,5 l Milch")).toEqual([{ name: "Milch", spec: "1,5 l" }]);
    expect(parseLine("Eier 6, 7up, Käse (gerieben)")).toEqual([{ name: "Eier 6", spec: "" }, { name: "7up", spec: "" }, { name: "Käse (gerieben)", spec: "" }]);
    expect(parseLine(" , ")).toEqual([]);
  });
  it("führt gleiche Namen zusammen", () => {
    expect(mergeItems([{ name: "Salat", spec: "" }], [{ name: "salat", spec: "2x" }])).toEqual([{ name: "salat", spec: "2x" }]);
  });
});
