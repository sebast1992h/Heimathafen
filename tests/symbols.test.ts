import { describe, expect, it } from "vitest";
import { dishSymbol, isSymbol, itemSymbol } from "@/lib/symbols";
import { ICONS } from "@/lib/symbol-icons";

const ITEMS: [string, string][] = [
  ["Mehl", "icon:mehl"], ["Weizenmehl", "icon:mehl"], ["Paniermehl", "icon:paniermehl"], ["Zucker", "icon:zucker"], ["Vanillezucker", "icon:zucker"],
  ["Sahne", "icon:sahne"], ["Schlagsahne", "icon:sahne"], ["saure Sahne", "icon:schmand"], ["Schmand", "icon:schmand"], ["Magerquark", "icon:quark"],
  ["Joghurt", "icon:joghurt"], ["Frischkäse", "icon:frischkaese"], ["Käse", "🧀"], ["geriebener Gouda", "🧀"], ["Backpulver", "icon:backpulver"], ["Trockenhefe", "icon:hefe"],
  ["Speisestärke", "icon:staerke"], ["Haferflocken", "icon:haferflocken"], ["rote Linsen", "icon:linsen"], ["Tofu", "icon:tofu"], ["Tomatenmark", "icon:tomatenmark"],
  ["passierte Tomaten", "icon:passata"], ["Gemüsebrühe", "icon:bruehe"], ["Pesto", "icon:pesto"], ["Balsamico-Essig", "icon:essig"], ["Pfeffer", "icon:gewuerze"],
  ["Tomaten", "🍅"], ["Zwiebeln", "🧅"], ["Knoblauchzehen", "🧄"], ["Kartoffeln", "🥔"], ["Süßkartoffeln", "🍠"], ["Möhren", "🥕"], ["Eisbergsalat", "🥬"],
  ["Paprika", "🫑"], ["Champignons", "🍄"], ["Mais", "🌽"], ["Zitrone", "🍋"], ["Äpfel", "🍎"], ["Apfelsaft", "🧃"], ["Erdbeeren", "🍓"],
  ["Milch", "🥛"], ["Kokosmilch", "🥥"], ["Eier", "🥚"], ["Ei", "🥚"], ["Butter", "🧈"], ["Erdnussbutter", "🥜"], ["Rinderhackfleisch", "🥩"], ["Hähnchenbrust", "🍗"],
  ["Schinken", "🥓"], ["Lachs", "🐟"], ["Toast", "🍞"], ["Baguette", "🥖"], ["Spaghetti", "🍝"], ["Lasagneplatten", "🍝"], ["Basmatireis", "🍚"], ["Olivenöl", "🫗"],
  ["Salz", "🧂"], ["Mineralwasser", "🥤"], ["Klopapier", "🧻"], ["Spülmittel", "🧼"],
];

describe("Symbole", () => {
  it.each(ITEMS)("%s", (name, sym) => expect(itemSymbol(name)).toBe(sym));
  it("nimmt das selbst gewählte, sonst die Warengruppe", () => {
    expect(itemSymbol(" Haferdrink ", { haferdrink: "icon:sahne" })).toBe("icon:sahne");
    expect(itemSymbol("Dingsbums")).toBe("🛒");
  });
  it("wählt Gerichte nach dem Grundwort", () => {
    expect([dishSymbol("Gemüsesuppe"), dishSymbol("Pizza Funghi"), dishSymbol("Nudelsalat"), dishSymbol("Spaghetti Bolognese", "🍽️"), dishSymbol("Irgendwas"), dishSymbol("Suppe", "🎂")])
      .toEqual(["🍲", "🍕", "🥗", "🍝", "🍽️", "🎂"]);
  });
  it("prüft gespeicherte Symbole", () => {
    expect(Object.keys(ICONS)).toHaveLength(20);
    expect(isSymbol("icon:mehl") && isSymbol("🥛") && isSymbol("🌶️")).toBe(true);
    expect(isSymbol("icon:nix") || isSymbol("abc") || isSymbol("<b>") || isSymbol("")).toBe(false);
  });
});
