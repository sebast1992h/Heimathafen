import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "hh-rest-"));
let T: typeof import("@/lib/api-token"), R: typeof import("@/app/api/v1/display/route"), D: typeof import("@/lib/display-rest");
let token: string;
const call = async (method: "GET" | "POST", body?: string, key = token) => {
  const r = await R[method](new Request("http://x/api/v1/display", { method, body, headers: { authorization: `Bearer ${key}` } }));
  return { status: r.status, body: await r.json() };
};

beforeAll(async () => {
  (await import("@/db")).getDb();
  [T, R, D] = await Promise.all([import("@/lib/api-token"), import("@/app/api/v1/display/route"), import("@/lib/display-rest")]);
  token = T.createApiToken(1);
});

describe("Ruhemodus über die Schnittstelle", () => {
  it("schaltet ein und aus, Wiederholungen ändern nichts", async () => {
    expect((await call("GET")).body).toEqual({ ruhe: false, seit: null });
    const on = await call("POST", '{"ruhe": true}');
    expect(on.body.ruhe).toBe(true);
    expect((await call("POST", '{"ruhe": "True"}')).body).toEqual(on.body);
    expect((await call("POST", '{"ruhe": false}')).body).toEqual({ ruhe: false, seit: null });
  });
  it("eine alte Berührung beendet keine neue Ruhe", async () => {
    D.setRest(true);
    const since = D.restSince()!;
    D.endRest(since - 1);
    expect(D.restSince()).toBe(since);
    D.endRest(since);
    expect(D.restSince()).toBeNull();
  });
  it("lehnt Falsches ab, auch ältere Schlüssel ohne das Recht", async () => {
    for (const b of ["{}", "null", '{"ruhe": 1}', "kaputt"]) expect((await call("POST", b)).status).toBe(400);
    expect((await call("GET", undefined, "hh_falsch")).status).toBe(401);
    (await import("@/lib/settings")).deleteSetting("api_token_display");
    expect((await call("POST", '{"ruhe": true}')).status).toBe(403);
    expect(D.restSince()).toBeNull();
  });
});
