import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { costUsd, instructions, toItems } from "@/lib/ai-core";

const DATA = fs.mkdtempSync(path.join(os.tmpdir(), "hh-ai-"));
process.env.DATA_DIR = DATA;

let ctx: Record<string, unknown>;
const written: { sourceId: number; body: any }[] = []; // eslint-disable-line @typescript-eslint/no-explicit-any
let failAfter = 99;
vi.mock("@/lib/google", async (orig) => ({
  ...(await orig<object>()),
  getWriteTargets: () => ({ targets: [{ value: "local", label: "Nur in Heimathafen" }, { value: "g:7", label: "Familie" }], defaultTarget: "g:7" }),
  createGoogleEvent: async (sourceId: number, body: unknown) => { if (written.length >= failAfter) throw new Error("weg"); written.push({ sourceId, body }); },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirect"); } }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
vi.mock("@/lib/auth", async (orig) => ({ ...(await orig<object>()), getContext: async () => ctx }));

let seen: { url: string; headers: http.IncomingHttpHeaders; body: any }[] = []; // eslint-disable-line @typescript-eslint/no-explicit-any
let reply: { status: number; json: unknown };
let listed: unknown[] = [];
const server = http.createServer((req, res) => {
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => {
    if (req.method === "GET") { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ data: listed })); return; }
    seen.push({ url: req.url ?? "", headers: req.headers, body: JSON.parse(raw) });
    res.writeHead(reply.status, { "content-type": "application/json" });
    res.end(JSON.stringify(reply.json));
  });
});
const POST = {
  events: [{ title: "Elternabend", date: "2027-01-14", endDate: "", startTime: "19:00", endTime: "", location: "Aula", person: "Mia", unsure: false }],
  tasks: [{ title: "Zettel unterschreiben", date: "2027-01-10", person: "Papa", unsure: false }],
  shopping: [{ name: "Bastelkleber", amount: "1" }],
};
const claude = (data: unknown) => ({ status: 200, json: { stop_reason: "end_turn", usage: { input_tokens: 3000, output_tokens: 500 }, content: [{ type: "thinking", thinking: "" }, { type: "text", text: JSON.stringify(data) }] } });
const mistral = (data: unknown) => ({ status: 200, json: { usage: { prompt_tokens: 3000, completion_tokens: 500 }, choices: [{ finish_reason: "stop", message: { content: JSON.stringify(data) } }] } });
const fd = (o: Record<string, string | Blob>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.append(k, v); return f; };

type Db = import("better-sqlite3").Database;
let sql: Db, A: typeof import("@/app/ai-actions"), U: typeof import("@/app/audit-actions"), AI: typeof import("@/lib/ai");
const all = (q: string) => sql.prepare(q).all() as Record<string, any>[]; // eslint-disable-line @typescript-eslint/no-explicit-any

beforeAll(async () => {
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  process.env.AI_API_BASE = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const { getDb } = await import("@/db");
  sql = getDb().$client;
  [A, U, AI] = await Promise.all([import("@/app/ai-actions"), import("@/app/audit-actions"), import("@/lib/ai")]);
  sql.prepare("insert into families (id,name,created_at) values (1,'Test',1)").run();
  const user = sql.prepare("insert into users (id,family_id,name,role,color_key,in_school,active,created_at) values (?,1,?,?,'teal',?,1,1)");
  user.run(1, "Papa", "admin", 0);
  user.run(2, "Mia", "child", 1);
  ctx = { family: { id: 1 }, user: { id: 1, role: "admin" }, people: all("select id, name, role, in_school as inSchool from users"), tz: "Europe/Berlin", canEdit: true, isDisplay: false };
});
afterAll(() => server.close());
beforeEach(() => { seen = []; });

const setup = (o: Record<string, string> = {}) => A.saveAiSettings(fd({ on: "on", provider: "claude", model_claude: "", limit: "5", key_claude: "sk-test-12345678", key_mistral: "mk-test-12345678", ...o }));

describe("Prüfung der Antwort", () => {
  const people = [{ id: 2, name: "Mia" }];
  it("ordnet Personen zu und markiert Unsicheres", () => {
    const items = toItems("post", { events: [{ title: "A", date: "2027-02-30", person: "mia" }, { title: "" }], tasks: "quatsch" }, people);
    expect(items).toEqual([expect.objectContaining({ type: "event", date: "", personId: 2, unsure: true })]);
  });
  it("übersteht beliebigen Unsinn", () => {
    for (const x of [null, 5, "x", [], { events: [null, 3] }, { lessons: [{ weekday: 9 }] }]) {
      expect(toItems("post", x, people)).toEqual([]);
      expect(toItems("timetable", x, people)).toEqual([]);
    }
  });
  it("rechnet Kosten mit EU-Aufschlag nur bei Mistral", () => {
    expect(costUsd("claude-haiku-5-5", 1_000_000, 1_000_000)).toBeCloseTo(0.6);
    expect(costUsd("mistral-small-latest", 1_000_000, 1_000_000, 0, true)).toBeCloseTo(0.825);
    expect(costUsd("claude-sonnet-5-6", 1_000_000, 0, 0, true)).toBeCloseTo(2);
  });
  it("sendet Vornamen nur beim Brief", () => {
    expect(instructions("post", "2027-01-01", "Freitag", ["Mia"])).toContain("Mia");
    expect(instructions("recipe", "2027-01-01", "Freitag", ["Mia"])).not.toContain("Mia");
  });
});

describe("Erfassen", () => {
  it("speichert den Schlüssel verschlüsselt und nicht im Verlauf", async () => {
    expect(await setup()).toEqual({ ok: true });
    expect(JSON.stringify(all("select * from settings"))).not.toContain("sk-test");
    expect(JSON.stringify([all("select * from audit_activity"), all("select * from audit_change")])).not.toContain("sk-test");
  });
  it("schickt Claude das erwartete Format und speichert noch nichts", async () => {
    reply = claude(POST);
    const r = await A.aiAnalyze(fd({ kind: "post", text: "Elternabend am 14.1." }));
    expect(r).toMatchObject({ ok: true });
    expect(seen[0].url).toBe("/v1/messages");
    expect(seen[0].headers["x-api-key"]).toBe("sk-test-12345678");
    expect(seen[0].body.output_config.format.type).toBe("json_schema");
    expect(seen[0].body).not.toHaveProperty("temperature");
    expect(all("select * from events")).toHaveLength(0);
    expect(AI.getUsage()).toMatchObject({ count: 1 });
    expect(AI.getUsage().usd).toBeCloseTo(costUsd("claude-haiku-5-5", 3000, 500), 8);
  });
  it("entfernt Fotodaten und schickt PDFs als Dokument", async () => {
    const sharp = (await import("sharp")).default;
    const photo = await sharp({ create: { width: 3000, height: 1000, channels: 3, background: "#fff" } }).withExif({ IFD0: { Copyright: "geheim" } }).jpeg().toBuffer();
    reply = claude(POST);
    await A.aiAnalyze(fd({ kind: "post", file: new File([new Uint8Array(photo)], "a.jpg") }));
    const img = seen[0].body.messages[0].content[0];
    const sent = await sharp(Buffer.from(img.source.data, "base64")).metadata();
    expect(sent.width).toBe(2000);
    expect(sent.exif).toBeUndefined();
    await A.aiAnalyze(fd({ kind: "post", file: new File(["%PDF-1.4 /Type /Page"], "a.pdf") }));
    expect(seen[1].body.messages[0].content[0]).toMatchObject({ type: "document", source: { media_type: "application/pdf" } });
    expect(await A.aiAnalyze(fd({ kind: "post", file: new File(["kein Bild"], "a.jpg") }))).toHaveProperty("error");
  });
  it("übernimmt, erkennt Doppelte und lässt sich zurücknehmen", async () => {
    reply = claude(POST);
    const r = await A.aiAnalyze(fd({ kind: "post", text: "x" }));
    if ("error" in r) throw new Error(r.error);
    expect(await A.applyCapture("post", r.items, 0)).toEqual({ ok: true, added: 3 });
    expect(all("select title, start_time, end_time, person_ids from events")).toEqual([{ title: "Elternabend", start_time: "19:00", end_time: "20:00", person_ids: "2" }]);
    expect(all("select title, once_date, assignee_id, needs_approval from chores")).toEqual([{ title: "Zettel unterschreiben", once_date: "2027-01-10", assignee_id: 1, needs_approval: 0 }]);
    expect(all("select text from list_items")).toEqual([{ text: "Bastelkleber" }]);
    const again = await A.aiAnalyze(fd({ kind: "post", text: "x" }));
    expect("items" in again && again.items.map((i) => i.dup)).toEqual([true, true, true]);
    const act = all("select id from audit_activity where action = 'applyCapture'").at(-1)!;
    expect(await U.undoActivity(act.id)).toEqual({ ok: true });
    expect(all("select * from events")).toHaveLength(0);
    expect(all("select * from chores")).toHaveLength(0);
    expect(all("select * from list_items where deleted = 0")).toHaveLength(0);
  });
  it("schreibt Termine nach Google, ohne sie lokal anzulegen", async () => {
    sql.prepare("insert into google_accounts (id,family_id,owner_user_id,email,refresh_token_enc,created_at) values (1,1,1,'a@b.de','x',1)").run();
    sql.prepare("insert into calendar_sources (id,account_id,google_calendar_id,name,mode) values (7,1,'c','Familie','family')").run();
    const ev = (title: string) => ({ type: "event", title, date: "2027-02-01", startTime: "09:00", personId: 2 });
    expect(await A.applyGoogleCapture([ev("A"), { type: "task", title: "Ohne Tag" }], "g:7")).toHaveProperty("error");
    expect(await A.applyGoogleCapture([ev("A")], "g:8")).toHaveProperty("error");
    expect(written).toHaveLength(0);
    expect(await A.applyGoogleCapture([ev("A"), ev("B")], "g:7")).toMatchObject({ ok: true, added: 2 });
    expect(written[0]).toMatchObject({ sourceId: 7, body: { summary: "Mia: A", end: { dateTime: "2027-02-01T10:00:00" } } });
    expect(all("select * from events")).toHaveLength(0);
    expect(all("select blocked from audit_activity where action = 'applyGoogleCapture'").at(-1)!.blocked).toContain("Google");
    failAfter = 3;
    expect(await A.applyGoogleCapture([ev("C"), ev("D")], "g:7")).toMatchObject({ added: 1, failed: expect.any(String) });
  });
  it("speichert nichts, wenn ein Eintrag unvollständig ist", async () => {
    const bad = [{ type: "event", title: "Ok", date: "2027-01-01" }, { type: "task", title: "Ohne Tag", date: "" }];
    expect(await A.applyCapture("post", bad, 0)).toHaveProperty("error");
    expect(all("select * from events")).toHaveLength(0);
  });
  it("legt Stundenplan und Rezept über Mistral an", async () => {
    await setup({ provider: "mistral" });
    reply = mistral({ lessons: [{ weekday: 1, startTime: "8:00", endTime: "8:45", subject: "Mathe", room: "", unsure: false }] });
    const r = await A.aiAnalyze(fd({ kind: "timetable", personId: "2", file: new File(["%PDF-1.4 /Type /Page"], "a.pdf") }));
    if ("error" in r) throw new Error(r.error);
    expect(seen[0].url).toBe("/v1/chat/completions");
    expect(seen[0].body.response_format.json_schema.strict).toBe(true);
    expect(seen[0].body.messages[1].content[1].type).toBe("document_url");
    expect(await A.applyCapture("timetable", r.items, 1)).toHaveProperty("error"); // kein Schulkind
    expect(await A.applyCapture("timetable", r.items, 2)).toEqual({ ok: true, added: 1 });
    expect(all("select start_time, subject, person_id from timetable")).toEqual([{ start_time: "08:00", subject: "Mathe", person_id: 2 }]);
    reply = mistral({ title: "Pfannkuchen", ingredients: [{ name: "Mehl", amount: "250 g" }] });
    const c = await A.aiAnalyze(fd({ kind: "recipe", text: "Pfannkuchen" }));
    if ("error" in c) throw new Error(c.error);
    expect(await A.applyCapture("recipe", c.items, 0)).toEqual({ ok: true, added: 1 });
    expect(all("select title, ingredients_json from recipes")).toEqual([{ title: "Pfannkuchen", ingredients_json: '[{"name":"Mehl","spec":"250 g"}]' }]);
  });
  it("hält das Monatslimit ein und zählt Fehlversuche nicht", async () => {
    const before = AI.getUsage();
    reply = { status: 401, json: {} };
    expect(await A.aiAnalyze(fd({ kind: "post", text: "x" }))).toMatchObject({ error: expect.stringContaining("Schlüssel") });
    expect(AI.getUsage().count).toBe(before.count);
    expect(AI.getUsage().usd).toBeCloseTo(before.usd, 8);
    await setup({ limit: "0" });
    seen = [];
    expect(await A.aiAnalyze(fd({ kind: "post", text: "x" }))).toMatchObject({ error: expect.stringContaining("Monatslimit") });
    expect(seen).toHaveLength(0);
  });
  it("lässt Kinder und das Wanddisplay nicht heran", async () => {
    const own = ctx;
    for (const c of [{ ...own, canEdit: false }, { ...own, isDisplay: true }]) {
      ctx = c;
      expect(await A.aiAnalyze(fd({ kind: "post", text: "x" }))).toHaveProperty("error");
      expect(await setup()).toHaveProperty("error");
    }
    ctx = own;
  });
});

describe("Modellwahl", () => {
  const yes = { supported: true }, caps = { image_input: yes, pdf_input: yes, structured_outputs: yes };
  const model = (id: string, line: string) => ({ id, line, lifecycle: "active", created_at: "2026-01-01T00:00:00Z", display_name: id, capabilities: caps });
  it("fragt die Liste ab, nimmt automatisch Haiku und meldet ein verschwundenes Modell", async () => {
    listed = [model("claude-haiku-5-5", "haiku"), model("claude-neu", "opus")];
    await setup();
    expect(await A.refreshAiModels("claude")).toEqual({ ok: true, found: 2 });
    expect(AI.modelOf(AI.getAiSettings())).toMatchObject({ id: "claude-haiku-5-5", auto: true, missing: false });
    await setup({ model_claude: "claude-neu" });
    expect(AI.modelOf(AI.getAiSettings())).toMatchObject({ id: "claude-neu", auto: false, price: null });
    listed = [model("claude-haiku-5-5", "haiku")];
    await A.refreshAiModels("claude");
    seen = [];
    expect(await A.aiAnalyze(fd({ kind: "post", text: "Hallo" }))).toHaveProperty("error", expect.stringContaining("gibt es nicht mehr"));
    expect(seen).toHaveLength(0);
  });
});
