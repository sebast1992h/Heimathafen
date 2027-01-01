import { describe, expect, it } from "vitest";
import { itemKey, tidyName, translator } from "@/lib/item-names";

const catalog = { Milch: "Milch", Rahm: "Sahne", Rüebli: "Karotten", Zwiebeln: "Zwiebeln", Eier: "Eier", Äpfel: "Äpfel", Linsen: "Linsen", "Rote Bete": "Rote Bete", Reis: "Reis", Eis: "Eis", Tomaten: "Tomaten" };
const t = (name: string, spec = "") => tidyName(name, spec, catalog);

describe("Namen für die Einkaufsliste", () => {
  it("trennt Zusätze vom Namen", () => {
    expect(t("vegane Milch", "200 ml")).toEqual({ name: "Milch", spec: "200 ml, vegan" });
    expect(t("Bio-Eier")).toEqual({ name: "Eier", spec: "Bio" });
    expect(t("frische vegane Sahne")).toEqual({ name: "Sahne", spec: "frisch, vegan" });
    expect(t("Joghurt (laktosefrei)")).toEqual({ name: "Joghurt", spec: "laktosefrei" });
    expect(t("Milch, vegan", "vegan")).toEqual({ name: "Milch", spec: "vegan" });
    expect(tidyName("vegane Milch", "")).toEqual({ name: "Milch", spec: "vegan" });
  });
  it("lässt eigene Produkte, wie sie sind", () => {
    for (const n of ["Kokosmilch", "passierte Tomaten", "gehackte Tomaten", "Frischkäse", "Rote Bete", "Reis", "Eis", "Biomüllbeutel"]) expect(t(n)).toEqual({ name: n, spec: "" });
  });
  it("gleicht mit dem Katalog ab", () => {
    expect(t("Zwiebel", "2").name).toBe("Zwiebeln");
    expect(t("Ei").name).toBe("Eier");
    expect(t("Apfel").name).toBe("Äpfel");
    expect(t("Karotte").name).toBe("Karotten");
    expect(t("rote Linsen", "200 g")).toEqual({ name: "Linsen", spec: "200 g, rot" });
  });
  it("unterscheidet Zusätze, nicht Mengen", () => {
    expect(itemKey("Milch", "1 l")).toBe(itemKey("milch", "200 ml"));
    expect(itemKey("Milch", "200 ml, vegan")).not.toBe(itemKey("Milch", ""));
  });
  it("übersetzt in die Bezeichnung von Bring! und zurück", () => {
    const n = translator(catalog);
    expect([n.toBring("Karotten"), n.toBring("Sahne"), n.toBring("Sojadrink")]).toEqual(["Rüebli", "Rahm", "Sojadrink"]);
    expect([n.fromBring("Rüebli"), n.fromBring("Sojadrink")]).toEqual(["Karotten", "Sojadrink"]);
  });
});
