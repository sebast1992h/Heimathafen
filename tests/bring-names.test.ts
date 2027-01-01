import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "hh-names-"));
const pushed: { itemId: string; spec: string }[] = [];
const srv = http.createServer((q, r) => {
  let raw = "";
  q.on("data", (c) => (raw += c));
  q.on("end", () => {
    const send = (b: unknown) => { r.writeHead(200, { "content-type": "application/json" }); r.end(JSON.stringify(b)); };
    if (q.url === "/katalog.json") return send({ Rahm: "Sahne", "Rüebli": "Karotten", Milch: "Milch", Zwiebeln: "Zwiebeln" });
    if (q.url!.includes("bringauth")) return send({ uuid: "u", access_token: "t", expires_in: 3600 });
    if (q.method === "PUT") { pushed.push(...JSON.parse(raw).changes); return send({}); }
    send({ items: { purchase: [{ uuid: "r1", itemId: "Rüebli", specification: "1 kg" }], recently: [] } });
  });
});
beforeAll(async () => {
  await new Promise<void>((ok) => srv.listen(0, ok));
  const base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`;
  Object.assign(process.env, { BRING_API_URL: base, BRING_CATALOG_URL: `${base}/katalog.json` });
});
afterAll(() => { srv.close(); });

describe("Namen beim Bring!-Abgleich", () => {
  it("sendet Bring!-Bezeichnungen und zeigt deutsche Namen", async () => {
    const { getDb } = await import("@/db");
    const s = await import("@/db/schema");
    const { encrypt } = await import("@/lib/secret");
    const { syncLink } = await import("@/lib/bring-sync");
    const { newItem } = await import("@/lib/list-item");
    const db = getDb();
    const family = db.insert(s.families).values({ name: "T" }).returning().get();
    const list = db.insert(s.lists).values({ familyId: family.id, title: "Einkauf" }).returning().get();
    const acc = db.insert(s.bringAccounts).values({ familyId: family.id, email: "a@b.de", passwordEnc: encrypt("p"), userUuid: "u" } as typeof s.bringAccounts.$inferInsert).returning().get();
    const link = db.insert(s.bringLinks).values({ listId: list.id, accountId: acc.id, bringListUuid: "L", bringListName: "L" }).returning().get();
    expect(await syncLink(link.id)).toBeNull();
    expect(db.select().from(s.listItems).all().map((i) => i.text)).toEqual(["Karotten"]);

    for (const [n, spec] of [["vegane Sahne", "200 ml"], ["Zwiebel", "2"]]) db.insert(s.listItems).values({ listId: list.id, ...newItem(family.id, n, spec) }).run();
    expect(await syncLink(link.id)).toBeNull();
    expect(pushed.map((p) => [p.itemId, p.spec])).toEqual([["Rahm", "200 ml, vegan"], ["Zwiebeln", "2"]]);
  });
});
