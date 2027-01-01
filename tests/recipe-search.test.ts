import { describe, expect, it } from "vitest";
import { MAX_CHECK, searchInput, sources } from "@/lib/recipe-search";

describe("Rezeptsuche", () => {
  it("nimmt nur die genannten Quellen, ohne Doppelte und ohne fremde Protokolle", () => {
    const ref = (url: string) => ({ type: "tool_reference", tool: "web_search", title: "T", url });
    const raw = { outputs: [{ type: "tool.execution" }, { type: "message.output", content: [
      { type: "text", text: "siehe https://erfunden.example/x" }, ref("https://a.example/1"), ref("https://a.example/1"), ref("javascript:alert(1)"), ref("file:///etc/passwd"),
    ] }] };
    expect(sources(raw)).toEqual([{ url: "https://a.example/1", title: "T" }]);
    const many = { outputs: [{ content: Array.from({ length: 20 }, (_, i) => ref(`https://a.example/${i}`)) }] };
    expect(sources(many)).toHaveLength(MAX_CHECK);
  });
  it("hält unlesbare Antworten aus", () => {
    for (const raw of [null, {}, { outputs: "x" }, { outputs: [{ content: "nur Text" }] }]) expect(sources(raw)).toEqual([]);
  });
  it("schickt Gericht und Vorlieben", () => {
    expect(searchInput("Linsensuppe", "vegan")).toBe("Rezept für „Linsensuppe“. Vorlieben: vegan");
  });
});
