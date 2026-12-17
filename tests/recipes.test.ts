import { describe, expect, it } from "vitest";
import { splitIngredient, formatQty } from "../src/lib/ingredients";
import { extractRecipe } from "../src/lib/webrecipe";

describe("Zutaten zerlegen", () => {
  const t = (l: string) => splitIngredient(l);
  it("Menge, Einheit und Name", () => {
    expect(t("200 g Mehl")).toEqual({ name: "Mehl", spec: "200 g" });
    expect(t("400g Tomaten")).toEqual({ name: "Tomaten", spec: "400 g" });
    expect(t("1 EL Olivenöl")).toEqual({ name: "Olivenöl", spec: "1 EL" });
    expect(t("1,5 l Brühe")).toEqual({ name: "Brühe", spec: "1,5 l" });
    expect(t("½ Bund Petersilie")).toEqual({ name: "Petersilie", spec: "0.5 Bund" });
    expect(t("ca. 250 ml Milch")).toEqual({ name: "Milch", spec: "250 ml" });
  });
  it("Anzahl ohne Einheit, Zusätze fallen weg", () => {
    expect(t("2 Zwiebeln, fein gehackt")).toEqual({ name: "Zwiebeln", spec: "2" });
    expect(t("3-4 Karotten (groß)")).toEqual({ name: "Karotten", spec: "3-4" });
  });
  it("ohne Menge bleibt der Name", () => {
    expect(t("Salz und Pfeffer")).toEqual({ name: "Salz und Pfeffer", spec: "" });
    expect(t("Parmesan, gerieben")).toEqual({ name: "Parmesan", spec: "" });
  });
  it("formatiert Mengen", () => {
    expect(formatQty(1.5)).toBe("1,5");
    expect(formatQty(2)).toBe("2");
    expect(formatQty(0.333333)).toBe("0,33");
  });
});

const ld = (o: unknown) => `<html><head><title>Seite</title><script type="application/ld+json">${JSON.stringify(o)}</script></head></html>`;

describe("Rezepte aus Webseiten lesen", () => {
  it("liest ein Recipe aus JSON-LD (auch in @graph)", () => {
    const html = ld({ "@context": "https://schema.org", "@graph": [{ "@type": "WebSite" }, {
      "@type": ["Recipe"], name: "Spaghetti &amp; Sauce", image: [{ "@type": "ImageObject", url: "/bild.jpg" }],
      recipeIngredient: ["200 g Spaghetti", " 1 Dose  Tomaten "],
    }] });
    expect(extractRecipe(html, "https://beispiel.de/rezept/1")).toEqual({
      title: "Spaghetti & Sauce", imageUrl: "https://beispiel.de/bild.jpg", ingredients: ["200 g Spaghetti", "1 Dose Tomaten"],
    });
  });
  it("nimmt Open-Graph-Angaben, wenn es keine Rezeptdaten gibt", () => {
    const html = `<head><title>Titel</title><meta content="https://x.de/b.png" property="og:image"><meta property="og:title" content="Kuchen"></head>`;
    expect(extractRecipe(html, "https://x.de/")).toEqual({ title: "Kuchen", imageUrl: "https://x.de/b.png", ingredients: [] });
  });
  it("kommt mit kaputtem JSON und fremden Adressen klar", () => {
    const html = `<script type="application/ld+json">{kaputt</script><meta property="og:image" content="javascript:alert(1)"><title>Nur Titel</title>`;
    expect(extractRecipe(html, "https://x.de/")).toEqual({ title: "Nur Titel", imageUrl: null, ingredients: [] });
  });
});
