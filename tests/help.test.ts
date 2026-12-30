import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { pageHelp, searchHelp, topicsFor } from "@/lib/help";
import { HELP_AREAS, HELP_PAGES, HELP_TOPICS } from "@/lib/help-content";
import { helpMarkdown } from "@/lib/help-markdown";

const root = path.join(__dirname, "..");
const files = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : [path.join(dir, e.name)]));
const src = files(path.join(root, "src")).filter((f) => /\.tsx?$/.test(f) && !/help-(content|markdown)/.test(f)).map((f) => fs.readFileSync(f, "utf8")).join("\n");
const routes = files(path.join(root, "src/app")).filter((f) => f.endsWith("page.tsx"))
  .map((f) => path.relative(path.join(root, "src/app"), path.dirname(f)).split(path.sep).filter((p) => !p.startsWith("(")).join("/")).map((r) => `/${r}`);

describe("Hilfe passt zur App", () => {
  it("jede Seite hat eine Hilfe", () => {
    // ohne Anmeldung, Weiterleitung, Druckseite; die Tafel gibt es nur am Wanddisplay, dort ohne „?“
    const without = ["/", "/login", "/setup", "/tiersitter/[id]", "/tafel"];
    expect(routes.filter((r) => !without.includes(r) && !pageHelp(r.replace(/\[id\]/, "3"), "profile"))).toEqual([]);
  });
  it("jeder Reiter der Verwaltung hat eine eigene Hilfe", () => {
    const tabs = [...fs.readFileSync(path.join(root, "src/app/(app)/verwaltung/page.tsx"), "utf8").split("const TABS = [")[1].split("] as const")[0].matchAll(/\["(\w+)"/g)].map((m) => m[1]);
    expect(tabs.length).toBeGreaterThan(5);
    expect(tabs.filter((t) => !HELP_PAGES.some((p) => p.path === `/verwaltung?tab=${t}`))).toEqual([]);
  });
  it("jede fett genannte Beschriftung gibt es in der App", () => {
    // aus Bausteinen zusammengesetzt, steht deshalb nicht am Stück im Code
    const built = ["+ Expedition anlegen"];
    const texts = [...HELP_TOPICS.flatMap((t) => [t.text, t.note, ...(t.steps ?? [])]), ...HELP_PAGES.flatMap((p) => [p.text, ...p.steps])].filter(Boolean) as string[];
    const labels = new Set(texts.flatMap((t) => t.split("**").filter((_, i) => i % 2)));
    expect([...labels].filter((l) => !built.includes(l) && !src.includes(l))).toEqual([]);
    expect(texts.filter((t) => t.split("**").length % 2 === 0)).toEqual([]);
  });
  it("Links, Fragen und Kennungen stimmen", () => {
    const ids = HELP_TOPICS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(HELP_PAGES.flatMap((p) => p.topics).filter((t) => !ids.includes(t))).toEqual([]);
    expect([...src.matchAll(/(?:hilfe\?t=|\bhelp=")([\w-]+)/g)].map((m) => m[1]).filter((t) => !ids.includes(t))).toEqual([]);
    for (const t of HELP_TOPICS) {
      expect(!!t.href, t.id).toBe(!!t.link);
      if (t.href) expect(routes, t.id).toContain(t.href.split("?")[0]);
    }
    expect(HELP_PAGES.filter((p) => !routes.includes(p.path.split("?")[0]))).toEqual([]);
  });
  it("docs/hilfe.md ist auf dem Stand der App (sonst: npm run hilfe)", () => {
    expect(fs.readFileSync(path.join(root, "docs/hilfe.md"), "utf8")).toBe(helpMarkdown(HELP_AREAS, HELP_TOPICS));
  });
  it("die App schickt niemanden mehr zur README", () => expect(src).not.toMatch(/siehe README|der README/));
});

describe("Suche", () => {
  const first = (q: string, kid = false) => searchHelp(q, kid)[0]?.id;
  it("findet mit Alltagswörtern", () => {
    expect(Object.fromEntries(["Kind ist krank", "Urlaub", "müll", "Mull", "Geschenke verstecken", "Push kommt nicht an", "gelöscht", "wer ist dran", "Brückentag", "Backup", "Ausflüge", "Sportbeutel"].map((q) => [q, searchHelp(q).slice(0, 4).map((t) => t.id)]))).toMatchObject({
      "Kind ist krank": expect.arrayContaining(["krank"]), Urlaub: expect.arrayContaining(["packliste"]), "müll": expect.arrayContaining(["regeln"]), Mull: expect.arrayContaining(["regeln"]),
      "Geschenke verstecken": expect.arrayContaining(["geschenke"]), "Push kommt nicht an": expect.arrayContaining(["mitteilungen"]), "gelöscht": expect.arrayContaining(["rueckgaengig"]),
      "wer ist dran": expect.arrayContaining(["abwechseln"]), "Brückentag": expect.arrayContaining(["schulfrei"]), Backup: expect.arrayContaining(["sicherung"]), "Ausflüge": expect.arrayContaining(["packliste"]), Sportbeutel: expect.arrayContaining(["tasche"]),
    });
    expect(first("krank")).toBe("krank");
    expect(first("Müll")).toBe("regeln");
    expect(searchHelp("xyzabc")).toEqual([]);
    expect(searchHelp("  ")).toEqual([]);
  });
  it("zeigt Kindern nur Fragen in ihrer Sprache", () => {
    expect(topicsFor(true).length).toBeGreaterThan(8);
    expect(searchHelp("Datensicherung", true)).toEqual([]);
    expect(searchHelp("Punkte", true).every((t) => t.kid)).toBe(true);
  });
});
