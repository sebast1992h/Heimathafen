/** Neuer Listeneintrag: Name aufgeräumt, Zusätze bei der Angabe, Kategorie passend. */
import { bringCatalog } from "./bring-catalog";
import { categoryFor } from "./category-db";
import { guessCategory } from "./categories";
import { tidyName } from "./item-names";

export function newItem(familyId: number, rawName: string, rawSpec = "") {
  const { name, spec } = tidyName(rawName, rawSpec, bringCatalog());
  const category = spec.includes("tiefgekühlt") ? "tiefkuehl" : categoryFor(familyId, name) ?? guessCategory(rawName);
  return { text: name.slice(0, 80), spec: spec.slice(0, 40), category };
}
