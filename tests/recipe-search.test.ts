import { describe, expect, it } from "vitest";
import { MAX_CHECK, searchInput, sources } from "@/lib/recipe-search";

describe("Rezeptsuche", () => {
  it("nimmt Verweise vor Adressen aus dem Text, ohne Doppelte und ohne fremde Protokolle", () => {
    const ref = (url: string) => ({ type: "tool_reference", tool: "web_search", title: "T", url });
    const raw = { outputs: [{ type: "tool.execution" }, { type: "message.output", content: [
      { type: "text", text: "siehe https://erfunden.example/x" }, ref("https://a.example/1"), ref("https://a.example/1"), ref("javascript:alert(1)"), ref("file:///etc/passwd"),
    ] }] };
    expect(sources(raw)).toEqual([{ url: "https://a.example/1", title: "T" }, { url: "https://erfunden.example/x", title: "" }]);
    const many = { outputs: [{ content: Array.from({ length: 20 }, (_, i) => ref(`https://a.example/${i}`)) }] };
    expect(sources(many)).toHaveLength(MAX_CHECK);
  });
  it("findet Adressen auch ohne Verweise, im reinen Text und in Markdown", () => {
    const urls = (content: unknown) => sources({ outputs: [{ type: "message.output", content }] }).map((s) => s.url);
    expect(urls("1. https://a.example/suppe.html.\n2. [Suppe](https://b.example/r?x=1), **https://c.example/s**")).toEqual(["https://a.example/suppe.html", "https://b.example/r?x=1", "https://c.example/s"]);
    expect(urls([{ type: "text", text: "https://a.exam" }, { type: "text", text: "ple/x" }])).toEqual(["https://a.example/x"]);
  });
  it("hält unlesbare Antworten aus", () => {
    for (const raw of [null, {}, { outputs: "x" }, { outputs: [{ content: "nur Text" }] }, { outputs: [{ content: [null, 3] }] }]) expect(sources(raw)).toEqual([]);
  });
  it("schickt Gericht und Vorlieben", () => {
    expect(searchInput("Linsensuppe", "vegan")).toBe("Rezept für „Linsensuppe“. Vorlieben: vegan");
  });
});
