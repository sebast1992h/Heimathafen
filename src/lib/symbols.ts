// Symbol zu einer Sache oder einem Gericht, nur aus dem Namen. Ein Symbol ist ein Emoji oder "icon:<id>" (eigene Zeichnung).
import { categoryInfo, guessCategory } from "./categories";
import { ICONS } from "./symbol-icons";

// "~wort" zählt nur am Wortende, "=wort" nur als ganzes Wort, mit Leerzeichen als Wortgruppe.
type Rules = [symbol: string, words: string][];

const ITEMS: Rules = [
  ["icon:mehl", "mehl"], ["icon:zucker", "zucker"], ["icon:sahne", "sahne"], ["icon:quark", "quark"], ["icon:joghurt", "joghurt|jogurt|skyr"],
  ["icon:frischkaese", "frischkäse|mascarpone|ricotta"], ["icon:schmand", "schmand|saure sahne|sauerrahm|creme fraiche|crème fraîche|crème fraiche"],
  ["icon:backpulver", "backpulver|natron|puddingpulver|vanillin"], ["icon:hefe", "hefe"], ["icon:staerke", "speisestärke|stärke"],
  ["icon:paniermehl", "paniermehl|semmelbrösel|brösel"], ["icon:haferflocken", "haferflocken|flocken|müsli|cornflakes|grieß"], ["icon:linsen", "linsen"],
  ["icon:tofu", "tofu|tempeh"], ["icon:tomatenmark", "tomatenmark|=senf|ketchup|mayonnaise|mayo"], ["icon:passata", "passierte tomaten|stückige tomaten|passata|dosentomaten|tomatensauce|tomatensoße"],
  ["icon:bruehe", "brühe|fond|bouillon"], ["icon:pesto", "pesto"], ["icon:essig", "essig|sojasauce|sojasoße"],
  ["icon:gewuerze", "gewürz|pfeffer|paprikapulver|curry|zimt|muskat|kurkuma|kümmel|vanille"],
  ["🧂", "salz"], ["🫗", "~öl"], ["🍅", "tomate"], ["🧅", "zwiebel|schalotte"], ["🧄", "knoblauch"], ["🥔", "kartoffel"], ["🍠", "süßkartoffel"],
  ["🥕", "karotte|möhre|wurzel"], ["🥒", "gurke|zucchini"], ["🫑", "paprika"], ["🌶️", "chili|peperoni"], ["🥬", "salat|spinat|kohl|mangold|rucola|lauch|porree|sellerie|fenchel"],
  ["🥦", "brokkoli|blumenkohl"], ["🍄", "pilz|champignon|pfifferling"], ["🌽", "=mais|maiskolben"], ["🥑", "avocado"], ["🍆", "aubergine"], ["🎃", "kürbis"], ["🫚", "ingwer"],
  ["🫛", "erbsen|zuckerschoten"], ["🫘", "bohnen|kichererbsen"], ["🫒", "olive|oliven"], ["🌿", "kräuter|petersilie|basilikum|schnittlauch|koriander|dill|minze|rosmarin|thymian|oregano|salbei|spargel"],
  ["🍋", "zitrone|limette"], ["🍎", "apfel|äpfel"], ["🍐", "birne"], ["🍌", "banane"], ["🍊", "orange|mandarine|clementine"], ["🍓", "erdbeere|himbeere"], ["🫐", "beere"],
  ["🍇", "traube|rosinen"], ["🍒", "kirsche"], ["🍑", "pfirsich|nektarine|aprikose"], ["🍍", "ananas"], ["🥭", "mango"], ["🥝", "kiwi"], ["🍉", "wassermelone"], ["🍈", "melone"],
  ["🥛", "milch|kefir|haferdrink"], ["🥥", "kokos|kokosmilch"], ["🧀", "käse|mozzarella|parmesan|feta|gouda|emmentaler|halloumi"], ["🥚", "=ei|eier"], ["🧈", "butter|margarine"],
  ["🍨", "eiscreme|speiseeis|=eis"], ["🥩", "fleisch|hack|rind|schwein|steak|schnitzel|gulasch|kassler"], ["🍗", "hähnchen|hühnchen|huhn|pute|geflügel"],
  ["🥓", "speck|schinken|bacon|salami|aufschnitt"], ["🌭", "wurst|würstchen"], ["🐟", "fisch|lachs|forelle|fischstäbchen"], ["🥫", "thunfisch|konserve|=dose|=dosen"], ["🦐", "garnele|shrimps|scampi"],
  ["🍞", "brot|toast"], ["🥖", "baguette|brötchen|semmel|ciabatta"], ["🥐", "croissant"], ["🥨", "brezel|laugen"], ["🫓", "fladenbrot|wrap|tortilla|teig"],
  ["🍝", "nudel|spaghetti|penne|fusilli|tagliatelle|lasagneplatten|tortellini|ravioli|gnocchi|spätzle|maultaschen"], ["🍚", "reis|couscous|bulgur|quinoa"], ["🌾", "hirse|dinkel|weizen"],
  ["🍯", "honig|sirup"], ["🫙", "marmelade|konfitüre|soße|sauce|dressing|brotaufstrich"], ["🥜", "nuss|nüsse|mandel|erdnuss|erdnussbutter|cashew"], ["🍫", "schokolade|kakao|nutella|riegel"],
  ["🍪", "keks|plätzchen"], ["🍰", "kuchen|torte"], ["🍿", "popcorn"], ["🥔", "chips"], ["🥨", "salzstangen"], ["🍬", "bonbon|gummibär|süßigkeit|lakritz|kaugummi"], ["🍟", "pommes"], ["🍕", "pizza"],
  ["☕", "kaffee|espresso"], ["🍵", "=tee"], ["🧃", "saft|schorle"], ["🥤", "cola|limo|sprudel|wasser|spezi|fanta|sprite"], ["🍺", "bier"], ["🍷", "wein|sekt"], ["🧊", "tiefkühl|=eiswürfel"],
  ["🧻", "toilettenpapier|klopapier|küchenrolle|taschentuch"], ["🧼", "seife|spülmittel|waschmittel"], ["🧴", "shampoo|duschgel|creme|reiniger|deo"], ["🧽", "schwamm|lappen"], ["🪥", "zahnbürste|zahnpasta"],
  ["🗑️", "müllbeutel|müllsack"], ["🔋", "batterie"], ["💡", "glühbirne"],
];

const DISHES: Rules = [
  ["🍝", "spaghetti|nudel|pasta|lasagne|penne|bolognese|carbonara|tortellini|ravioli|gnocchi|spätzle"], ["🍕", "pizza|flammkuchen"], ["🍲", "suppe|eintopf|gulasch"],
  ["🥗", "salat|bowl"], ["🥞", "pfannkuchen|pancake|crêpe|waffel|kaiserschmarrn"], ["🍔", "burger"], ["🌮", "taco"], ["🌯", "wrap|burrito|döner"], ["🍛", "curry"],
  ["🍚", "=reis|risotto|milchreis"], ["🍣", "sushi"], ["🍜", "ramen|wok|asia"], ["🐟", "fisch|lachs|fischstäbchen"], ["🍗", "hähnchen|huhn|pute"], ["🥩", "schnitzel|steak|braten|hack|frikadelle|bulette"],
  ["🌭", "wurst|würstchen|hotdog|hot dog"], ["🍟", "pommes"], ["🥔", "kartoffel|püree|reibekuchen"], ["🥘", "auflauf|pfanne|gratin|paella"], ["🥪", "brot|sandwich|toast|abendbrot|brotzeit"],
  ["🥚", "=ei|eier|omelett"], ["🥣", "müsli|porridge|joghurt"], ["🍰", "kuchen|torte"], ["🍨", "eis|pudding|dessert"], ["🍎", "obst"], ["🥦", "gemüse|brokkoli"], ["🥟", "maultaschen|teigtaschen|knödel|klöße"],
];

/** Das deutsche Grundwort steht hinten: Es gewinnt der Treffer, der am weitesten hinten endet, dann der längere. */
function match(name: string, rules: Rules): string | null {
  const text = name.toLowerCase().replace(/\s+/g, " ").trim();
  const tokens = text.split(/[^\p{L}-]+/u).filter(Boolean);
  let best: { symbol: string; end: number; len: number } | null = null;
  const take = (symbol: string, end: number, len: number) => {
    if (!best || end > best.end || (end === best.end && len > best.len)) best = { symbol, end, len };
  };
  for (const [symbol, words] of rules) {
    for (const w of words.split("|")) {
      if (w.includes(" ")) {
        const i = text.indexOf(w);
        if (i >= 0) take(symbol, text.length + 1, w.length);
        continue;
      }
      const exact = w.startsWith("="), suffix = w.startsWith("~"), k = exact || suffix ? w.slice(1) : w;
      let pos = 0;
      for (const t of tokens) {
        const at = text.indexOf(t, pos);
        pos = at + t.length;
        const i = exact ? (t === k ? 0 : -1) : suffix ? (t.endsWith(k) ? t.length - k.length : -1) : t.lastIndexOf(k);
        if (i >= 0) take(symbol, at + i + k.length, k.length);
      }
    }
  }
  return (best as { symbol: string } | null)?.symbol ?? null;
}

export const symbolKey = (name: string) => name.trim().toLowerCase();

/** Symbol einer Sache: selbst gewählt, sonst Wortliste, sonst das der Warengruppe. */
export function itemSymbol(name: string, own: Record<string, string> = {}): string {
  return own[symbolKey(name)] ?? match(name, ITEMS) ?? categoryInfo(guessCategory(name)).emoji;
}

/** Symbol eines Gerichts ohne Foto; ein bewusst gesetztes Emoji bleibt. */
export function dishSymbol(title: string, emoji?: string | null): string {
  return emoji && emoji !== "🍽️" ? emoji : match(title, DISHES) ?? "🍽️";
}

export const isSymbol = (s: unknown): s is string =>
  typeof s === "string" && (s.startsWith("icon:") ? Object.hasOwn(ICONS, s.slice(5)) : s.length <= 16 && /^(\p{Extended_Pictographic}|\uFE0F|\u200D|\p{Emoji_Modifier})+$/u.test(s));
