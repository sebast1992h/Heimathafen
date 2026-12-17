// Liest Titel, Bild und Zutaten aus einer Rezeptseite (schema.org/Recipe als JSON-LD, sonst Open-Graph-Angaben).
export type WebRecipe = { title: string | null; imageUrl: string | null; ingredients: string[] };

const decode = (s: string) =>
  s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
const tidy = (s: string) => decode(s).replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();

function jsonLd(html: string): unknown[] {
  const out: unknown[] = [];
  const re = /<script[^>]+type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi;
  for (let m; (m = re.exec(html)); ) {
    try { out.push(JSON.parse(m[1].trim())); } catch { /* kaputtes JSON überspringen */ }
  }
  return out;
}

function findRecipe(node: any): any | null {
  if (!node || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const n of node) { const r = findRecipe(n); if (r) return r; }
    return null;
  }
  const t = node["@type"];
  if ((Array.isArray(t) ? t : [t]).includes("Recipe")) return node;
  return node["@graph"] ? findRecipe(node["@graph"]) : null;
}

function imageOf(v: any): string | null {
  if (!v) return null;
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return imageOf(v[0]);
  return typeof v === "object" ? imageOf(v.url ?? v.contentUrl) : null;
}

function meta(html: string, prop: string): string | null {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    if (new RegExp(`(?:property|name)=["']${prop}["']`, "i").test(tag)) {
      const c = tag.match(/content=["']([^"']*)["']/i);
      if (c) return tidy(c[1]);
    }
  }
  return null;
}

export function extractRecipe(html: string, baseUrl: string): WebRecipe {
  const r = findRecipe(jsonLd(html));
  const abs = (u: string | null) => {
    if (!u) return null;
    try {
      const x = new URL(decode(u), baseUrl);
      return /^https?:$/.test(x.protocol) ? x.toString() : null;
    } catch { return null; }
  };
  const title = (r?.name && tidy(String(r.name))) || meta(html, "og:title") || tidy(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "") || null;
  const raw = r?.recipeIngredient ?? r?.ingredients ?? [];
  const ingredients = (Array.isArray(raw) ? raw : [raw]).map((i) => tidy(String(i))).filter(Boolean);
  return { title: title || null, imageUrl: abs(imageOf(r?.image)) ?? abs(meta(html, "og:image")), ingredients };
}
