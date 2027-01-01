import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const DATA = fs.mkdtempSync(path.join(os.tmpdir(), "hh-sug-"));
process.env.DATA_DIR = DATA;

let ctx: Record<string, unknown>;
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirect"); } }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
vi.mock("@/lib/auth", async (orig) => ({ ...(await orig<object>()), getContext: async () => ctx }));

let suggestions: unknown[] = [];
const sent: string[] = [];
const server = http.createServer((req, res) => {
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => {
    res.writeHead(200, { "content-type": "application/json" });
    if (req.method === "GET") return void res.end(JSON.stringify({ data: [] }));
    sent.push(raw);
    res.end(JSON.stringify({ content: [{ type: "text", text: JSON.stringify({ suggestions }) }], stop_reason: "end_turn", usage: { input_tokens: 500, output_tokens: 200 } }));
  });
});
beforeAll(async () => {
  await new Promise<void>((r) => server.listen(0, r));
  process.env.AI_API_BASE = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
afterAll(() => { server.close(); fs.rmSync(DATA, { recursive: true, force: true }); });

describe("Vorschläge holen und übernehmen", () => {
  it("fragt nur für freie Felder, legt neue Gerichte als Rezept an und überschreibt nichts", async () => {
    const { getDb } = await import("@/db");
    const { families, mealPlan, recipes } = await import("@/db/schema");
    const { saveAi, getUsage } = await import("@/lib/ai");
    const { nowIn, addDays } = await import("@/lib/dates");
    const { suggestMeals, applySuggestions } = await import("@/app/suggest-actions");
    const db = getDb();
    const family = db.insert(families).values({ name: "Test" }).returning().get();
    ctx = { family, user: { id: 1, role: "admin" }, people: [{ id: 1, name: "Geheimname" }], canEdit: true, isDisplay: false, tz: "Europe/Berlin" };
    saveAi({ on: true, provider: "claude", pick: { mistral: "", claude: "" }, eu: true, websearch: false, limit: 5, keys: { claude: "sk-test-123456" }, remove: [] });
    const day = addDays(nowIn("Europe/Berlin").date, 1), next = addDays(day, 1);
    db.insert(mealPlan).values({ familyId: family.id, date: day, slot: "dinner", title: "Pizza" }).run();

    suggestions = [{ cell: "1", title: "Linsencurry", reason: "schnell", ingredients: [{ name: "Linsen", amount: "200 g" }] }];
    const r = await suggestMeals({ days: [day, next], options: { slots: ["dinner"] } });
    if ("error" in r) throw new Error(r.error);
    expect(r.cells).toEqual([{ date: next, slot: "dinner" }]);
    expect(sent.at(-1)).toContain("Pizza");
    expect(sent.at(-1)).not.toContain("Geheimname");
    expect(getUsage().count).toBe(1);

    expect(await applySuggestions(r.items)).toMatchObject({ ok: true, added: 1, skipped: 0 });
    expect(db.select().from(recipes).all()).toMatchObject([{ title: "Linsencurry", source: "free", ingredientsJson: JSON.stringify([{ name: "Linsen", spec: "200 g" }]) }]);
    expect(await applySuggestions(r.items)).toMatchObject({ ok: true, added: 0, skipped: 1 });
    expect(db.select().from(mealPlan).all()).toHaveLength(2);

    expect(await suggestMeals({ days: [day], options: { slots: ["dinner"] } })).toEqual({ error: "Dort ist schon alles geplant." });

    const { rateRecipe, planShopping } = await import("@/app/suggest-actions");
    const { addPlanToList } = await import("@/app/meal-actions");
    const { lists, listItems } = await import("@/db/schema");
    const recipe = db.select().from(recipes).get()!;
    expect(await rateRecipe(recipe.id, 1)).toEqual({ ok: true });
    expect(await rateRecipe(recipe.id, 5)).toHaveProperty("error");
    expect(db.select().from(recipes).get()!.rating).toBe(1);

    const shop = await planShopping({ days: [day, next] });
    if ("error" in shop) throw new Error(shop.error);
    expect(shop).toMatchObject({ dishes: 2, missing: ["Pizza"], items: [{ name: "Linsen", spec: "200 g", on: true }] });
    const list = db.insert(lists).values({ familyId: family.id, title: "Einkauf" }).returning().get();
    expect(await addPlanToList(list.id, shop.items)).toEqual({ ok: true, added: 1, skipped: 0 });
    expect(db.select().from(listItems).all()).toMatchObject([{ text: "Linsen", spec: "200 g" }]);
  });

  it("geht weder am Wanddisplay noch für Kinder", async () => {
    const { suggestMeals, applySuggestions } = await import("@/app/suggest-actions");
    for (const who of [{ canEdit: false, isDisplay: false }, { canEdit: true, isDisplay: true }]) {
      ctx = { ...ctx, ...who };
      expect(await suggestMeals({ days: ["2099-01-01"], options: {} })).toHaveProperty("error");
      expect(await applySuggestions([])).toHaveProperty("error");
      const { rateRecipe, planShopping } = await import("@/app/suggest-actions");
      const { addPlanToList } = await import("@/app/meal-actions");
      expect(await rateRecipe(1, 1)).toHaveProperty("error");
      expect(await planShopping({ days: ["2099-01-01"] })).toHaveProperty("error");
      expect(await addPlanToList(1, [{ name: "x", spec: "" }])).toHaveProperty("error");
    }
  });
});
