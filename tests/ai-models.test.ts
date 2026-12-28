import { describe, expect, it } from "vitest";
import { costUsd, priceKey } from "@/lib/ai-core";
import { autoModel, findModel, parseClaude, parseMistral } from "@/lib/ai-models";

const yes = { supported: true }, caps = { image_input: yes, pdf_input: yes, structured_outputs: yes };
const claude = (id: string, line: string, created: string, more: object = {}) => ({ id, line, created_at: created, lifecycle: "active", display_name: id.toUpperCase(), capabilities: caps, ...more });
const mistral = (id: string, aliases: string[] = [], more: object = {}) => ({ id, aliases, capabilities: { completion_chat: true, vision: true }, ...more });

describe("Modell-Liste", () => {
  it("nimmt bei Claude das neueste passende Haiku", () => {
    const list = parseClaude({ data: [
      claude("claude-haiku-5-5", "haiku", "2026-01-01T00:00:00Z"), claude("claude-haiku-6", "haiku", "2027-01-01T00:00:00Z"),
      claude("claude-opus-9", "opus", "2027-02-01T00:00:00Z"), claude("claude-haiku-old", "haiku", "2025-01-01T00:00:00Z", { lifecycle: "retired" }),
      claude("claude-textonly", "haiku", "2028-01-01T00:00:00Z", { capabilities: { ...caps, image_input: { supported: false } } }),
    ] });
    expect(list.map((m) => m.id)).toEqual(["claude-opus-9", "claude-haiku-6", "claude-haiku-5-5"]);
    expect(autoModel("claude", list)).toBe("claude-haiku-6");
    expect(findModel(list, "claude-haiku-6")?.price).toBeNull();
    expect(autoModel("claude", [])).toBe("claude-haiku-5-5");
  });
  it("führt Mistral-Zweitnamen zusammen und bleibt bei Small", () => {
    const list = parseMistral({ data: [
      mistral("mistral-small-2603", ["mistral-small-latest"]), mistral("mistral-small-latest", ["mistral-small-2603"]),
      mistral("mistral-large-2700"), mistral("mistral-ocr", [], { capabilities: { ocr: true } }),
    ] });
    expect(list.map((m) => m.id)).toEqual(["mistral-small-latest", "mistral-large-2700"]);
    expect(findModel(list, "mistral-small-2603")?.price).toBe("mistral-small-latest");
    expect(autoModel("mistral", list)).toBe("mistral-small-latest");
    expect(autoModel("mistral", parseMistral([mistral("mistral-small-2900"), mistral("mistral-large-2700")]))).toBe("mistral-small-2900");
  });
  it("rechnet unbekannte Preise sehr teuer", () => {
    expect(priceKey("claude-haiku-5-5-20261001")).toBe("claude-haiku-5-5");
    expect(costUsd("neu", 1_000_000, 1_000_000)).toBe(90);
  });
});
