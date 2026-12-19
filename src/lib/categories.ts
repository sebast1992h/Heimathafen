// Kategorien für Einkaufslisten und eine einfache Stichwort-Erkennung (Deutsch).
export const CATEGORIES = [
  { key: "obst", label: "Obst & Gemüse", emoji: "🥬" },
  { key: "brot", label: "Brot & Backwaren", emoji: "🥖" },
  { key: "milch", label: "Milch, Käse & Eier", emoji: "🧀" },
  { key: "fleisch", label: "Fleisch & Fisch", emoji: "🥩" },
  { key: "vorrat", label: "Vorrat & Konserven", emoji: "🥫" },
  { key: "gewuerz", label: "Gewürze, Öl & Soßen", emoji: "🧂" },
  { key: "tiefkuehl", label: "Tiefkühl", emoji: "🧊" },
  { key: "getraenke", label: "Getränke", emoji: "🥤" },
  { key: "snacks", label: "Süßes & Snacks", emoji: "🍫" },
  { key: "haushalt", label: "Haushalt & Drogerie", emoji: "🧴" },
  { key: "sonstiges", label: "Sonstiges", emoji: "🛒" },
] as const;

export type CategoryKey = (typeof CATEGORIES)[number]["key"];
export const isCategory = (k: unknown): k is CategoryKey => CATEGORIES.some((c) => c.key === k);
export const categoryInfo = (k: string | null | undefined) => CATEGORIES.find((c) => c.key === k) ?? CATEGORIES[CATEGORIES.length - 1];

// Reihenfolge = Priorität: Spezielles vor Allgemeinem ("Tomatenmark" vor "Tomate", "Erdnussbutter" vor "Butter").
// sub = Teil eines Wortes (auch in Zusammensetzungen), exact = ganzes Wort.
const RULES: { key: CategoryKey; sub: string[]; exact?: string[] }[] = [
  { key: "tiefkuehl", sub: ["tiefkühl", "fischstäbchen", "speiseeis", "eiscreme", "tk-"], exact: ["eis", "pommes", "tk", "rahmspinat"] },
  { key: "haushalt", sub: ["toilettenpapier", "klopapier", "spülmittel", "waschmittel", "spülmaschinen", "müllbeutel", "müllsack", "küchenrolle", "taschentuch", "zahnpasta", "zahnbürste", "shampoo", "duschgel", "seife", "windel", "feuchttücher", "backpapier", "alufolie", "frischhaltefolie", "batterie", "glühbirne", "schwamm", "reiniger", "putzmittel", "deo", "tampon", "sonnencreme"], exact: ["tempo", "creme"] },
  { key: "getraenke", sub: ["wasser", "saft", "cola", "limo", "bier", "wein", "sekt", "schorle", "kaffee", "mineral", "sprudel", "energy", "smoothie", "spezi", "fanta", "sprite"], exact: ["tee", "gin", "rum", "vodka", "whisky"] },
  { key: "snacks", sub: ["schokolade", "keks", "gummibär", "bonbon", "süßigkeit", "riegel", "popcorn", "salzstangen", "kaugummi", "praline", "lakritz", "waffel"], exact: ["chips", "nüsse", "nuss", "erdnüsse", "snack", "snacks"] },
  { key: "gewuerz", sub: ["gewürz", "pfeffer", "paprikapulver", "curry", "zimt", "oregano", "essig", "senf", "ketchup", "mayonnaise", "sojasauce", "sojasoße", "brühe", "bouillon", "sauce", "soße", "dressing", "gewürzmischung", "kreuzkümmel", "kurkuma", "muskat", "chili"], exact: ["salz", "öl", "olivenöl", "rapsöl", "sonnenblumenöl", "pesto", "sambal"] },
  { key: "vorrat", sub: ["nudel", "spaghetti", "penne", "fusilli", "tagliatelle", "lasagneplatten", "basmati", "couscous", "bulgur", "hirse", "haferflocken", "müsli", "cornflakes", "mehl", "zucker", "backpulver", "trockenhefe", "vanille", "speisestärke", "konserve", "tomatenmark", "passierte", "dosentomaten", "stückige tomaten", "kidneybohnen", "kichererbsen", "linsen", "bohnen", "thunfisch", "erdnussbutter", "nutella", "marmelade", "konfitüre", "honig", "kokosmilch", "semmelbrösel", "paniermehl", "kakao", "mandeln", "rosinen", "polenta", "grieß", "maisstärke", "tortellini", "gnocchi", "ravioli"], exact: ["reis", "mais", "dose", "dosen", "linsen", "erbsen"] },
  { key: "fleisch", sub: ["fleisch", "hack", "hähnchen", "hühnchen", "huhn", "pute", "rind", "schwein", "schnitzel", "steak", "wurst", "schinken", "speck", "salami", "lachs", "fisch", "garnele", "forelle", "gyros", "aufschnitt", "leberkäse", "bacon", "kassler", "bratwurst", "würstchen"], exact: ["thunfischsteak"] },
  { key: "milch", sub: ["milch", "käse", "joghurt", "jogurt", "quark", "sahne", "butter", "skyr", "frischkäse", "mozzarella", "parmesan", "feta", "schmand", "creme fraiche", "crème fraîche", "margarine", "kefir", "ricotta", "mascarpone", "gouda", "emmentaler", "halloumi"], exact: ["ei", "eier"] },
  { key: "brot", sub: ["brot", "brötchen", "toast", "baguette", "semmel", "croissant", "brezel", "laugen", "kuchen", "torte", "fladenbrot", "wrap", "tortilla", "blätterteig", "hefeteig", "pizzateig", "burgerbrötchen"], exact: ["teig"] },
  { key: "obst", sub: ["apfel", "äpfel", "banane", "orange", "zitrone", "limette", "birne", "traube", "beere", "kirsche", "pfirsich", "melone", "ananas", "mango", "kiwi", "tomate", "gurke", "paprika", "zwiebel", "knoblauch", "kartoffel", "karotte", "möhre", "salat", "spinat", "brokkoli", "blumenkohl", "kohl", "zucchini", "aubergine", "pilz", "champignon", "lauch", "porree", "sellerie", "radieschen", "kürbis", "ingwer", "petersilie", "basilikum", "schnittlauch", "koriander", "dill", "minze", "rosmarin", "thymian", "avocado", "rucola", "fenchel", "spargel", "obst", "gemüse", "kräuter", "rote bete", "rübe", "mandarine", "clementine", "pflaume", "nektarine", "feige", "granatapfel", "mais-kolben", "kohlrabi", "mangold", "ruccola", "erbsen frisch", "bohnen frisch"] },
];

/** Rät die Kategorie aus dem Namen. Gibt null zurück, wenn nichts passt. */
export function guessCategory(name: string): CategoryKey | null {
  const text = name.toLowerCase();
  const tokens = text.split(/[^a-zäöüß-]+/).filter(Boolean);
  for (const rule of RULES) {
    if (rule.exact && tokens.some((t) => rule.exact!.includes(t))) return rule.key;
    if (rule.sub.some((k) => (k.includes(" ") || k.includes("-") ? text.includes(k) : tokens.some((t) => t.includes(k))))) return rule.key;
  }
  return null;
}
