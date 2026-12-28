import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Was passiert, wenn angebundene Anwendungen ausfallen oder anders antworten als erwartet
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "hh-outage-"));
let mode = "ok", logins = 0;
const srv = http.createServer((q, r) => {
  const u = q.url!;
  const send = (c: number, b: unknown) => { r.writeHead(c, { "content-type": typeof b === "string" ? "text/html" : "application/json" }); r.end(typeof b === "string" ? b : JSON.stringify(b)); };
  if (mode === "html") return send(200, "<html>Anmeldeseite</html>");
  if (u.includes("bringauth")) { logins++; return mode === "badpw" ? send(401, {}) : send(200, { uuid: "u", access_token: "t", expires_in: 1 }); }
  if (u.includes("bringlists")) {
    if (mode === "badpw") return send(401, {});
    if (mode === "renamed") return send(200, { items: { purchase: [{ id: "a", name: "Milch" }], recently: [] } });
    return send(200, mode === "changed" ? { purchase: [], recently: [] } : { items: { purchase: [{ uuid: "a", itemId: "Milch" }, { uuid: "b", itemId: "Brot" }], recently: [] } });
  }
  if (u.includes("/token")) return mode === "client" ? send(401, { error: "invalid_client", error_description: "The OAuth client was not found." }) : send(200, { access_token: "x", expires_in: 1 });
  if (u.includes("calendarList")) return send(200, mode === "changed" ? {} : { items: [{ id: "c1", summary: "Familie", accessRole: "owner" }] });
  if (u.includes("/events")) return mode === "gone" ? send(404, {}) : send(200, mode === "changed" ? { data: [] } : { items: [{ id: "e1", summary: "Zahnarzt", start: { date: "2027-01-05" }, end: { date: "2027-01-06" } }] });
  if (u.includes("SchoolHolidays")) return send(200, mode === "changed" ? { data: [] } : mode === "renamed" ? [{ title: "x" }] : [{ name: [{ language: "DE", text: "Ferien" }], startDate: "2027-03-01", endDate: "2027-03-10" }]);
  if (u.includes("forecast")) return mode === "down" ? send(500, {}) : send(200, { current: { temperature_2m: 25, weather_code: 0 }, daily: { temperature_2m_max: [28], temperature_2m_min: [18], precipitation_probability_max: [0], weather_code: [0] } });
  send(404, {});
});
let base = "", familyId = 0, userId = 0;
const count = async (table: string) => {
  const { getDb } = await import("@/db");
  return ((getDb() as unknown as { $client: { prepare(q: string): { get(): { n: number } } } }).$client).prepare(`select count(*) n from ${table}`).get().n;
};

beforeAll(async () => {
  await new Promise<void>((ok) => srv.listen(0, ok));
  base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`;
  Object.assign(process.env, { BRING_API_URL: base, GOOGLE_API_URL: base, GOOGLE_TOKEN_URL: `${base}/token`, HOLIDAYS_API_BASE: base, WEATHER_API_BASE: base });
  const { getDb } = await import("@/db");
  const s = await import("@/db/schema");
  familyId = getDb().insert(s.families).values({ name: "T", timezone: "Europe/Berlin" }).returning().get().id;
  userId = getDb().insert(s.users).values({ familyId, name: "A", role: "admin", colorKey: "blue" } as typeof s.users.$inferInsert).returning().get().id;
});
afterAll(() => { srv.close(); });

describe("Bring!", () => {
  let linkId = 0;
  it("löscht nichts, wenn die Antwort anders aussieht, und meldet es auf Deutsch", async () => {
    const { getDb } = await import("@/db");
    const s = await import("@/db/schema");
    const { encrypt } = await import("@/lib/secret");
    const { syncLink } = await import("@/lib/bring-sync");
    const db = getDb();
    const list = db.insert(s.lists).values({ familyId, title: "Einkauf", emoji: "x" }).returning().get();
    const acc = db.insert(s.bringAccounts).values({ familyId, email: "a@b.de", passwordEnc: encrypt("p"), userUuid: "u" } as typeof s.bringAccounts.$inferInsert).returning().get();
    linkId = db.insert(s.bringLinks).values({ listId: list.id, accountId: acc.id, bringListUuid: "L", bringListName: "L" }).returning().get().id;
    mode = "ok";
    expect(await syncLink(linkId)).toBeNull();
    for (const m of ["changed", "renamed", "html"]) {
      mode = m;
      expect(await syncLink(linkId)).toMatch(/unerwartet geantwortet/);
      expect(await count("list_items")).toBe(2);
    }
    process.env.BRING_API_URL = "http://127.0.0.1:1";
    expect(await syncLink(linkId)).toBe("Bring! ist nicht erreichbar. Bitte Adresse und Internetverbindung des Servers prüfen und später noch einmal versuchen.");
    process.env.BRING_API_URL = base;
  });
  it("versucht eine abgelehnte Anmeldung nur noch stündlich", async () => {
    const { syncAllBring } = await import("@/lib/bring-sync");
    mode = "badpw";
    await syncAllBring(); // erster Versuch, wird abgelehnt
    const after = logins;
    await syncAllBring();
    await syncAllBring();
    expect(logins).toBe(after);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 3_700_000);
    mode = "ok";
    await syncAllBring();
    vi.useRealTimers();
    expect(logins).toBeGreaterThan(after);
  });
});

describe("Google", () => {
  it("meldet verständlich und behält Kalender und Termine", async () => {
    const { getDb } = await import("@/db");
    const s = await import("@/db/schema");
    const { encrypt } = await import("@/lib/secret");
    const g = await import("@/lib/google");
    g.saveCredentials("id.apps.googleusercontent.com", "geheimgeheim");
    const acc = getDb().insert(s.googleAccounts).values({ familyId, ownerUserId: userId, email: "a@b.de", refreshTokenEnc: encrypt("r"), scope: "calendar.events" }).returning().get();
    mode = "ok";
    await g.refreshCalendarList(acc.id);
    const src = getDb().select().from(s.calendarSources).get()!;
    getDb().update(s.calendarSources).set({ enabled: true }).run();
    expect(await g.syncSource(src.id)).toBeNull();
    for (const [m, text] of [["client", /lehnt die Zugangsdaten ab/], ["gone", /gibt es bei Google nicht mehr/], ["changed", /unerwartet geantwortet/], ["html", /unerwartet|Fehler/]] as const) {
      mode = m;
      expect(await g.syncSource(src.id)).toMatch(text);
    }
    mode = "changed";
    await expect(g.refreshCalendarList(acc.id)).rejects.toThrow(/nichts geändert/);
    expect(await count("calendar_sources")).toBe(1);
    expect(await count("ext_events")).toBe(1);
  });
});

describe("Schulferien und Wetter", () => {
  it("behält die Ferien bei unerwarteter Antwort", async () => {
    const h = await import("@/lib/school-holidays");
    mode = "ok";
    expect(await h.ensureSchoolHolidays("BY", "2026-12-28", true)).toEqual({ ok: true });
    for (const m of ["changed", "renamed", "html"]) {
      mode = m;
      expect((await h.ensureSchoolHolidays("BY", "2026-12-28", true)).ok).toBe(false);
      expect(await count("school_holidays")).toBe(1);
    }
  });
  it("zeigt nach längerem Ausfall kein altes Wetter", async () => {
    const w = await import("@/lib/weather");
    mode = "ok";
    await w.getWeather(1, 1);
    mode = "down";
    vi.useFakeTimers({ toFake: ["Date"] });
    const t0 = Date.now();
    vi.setSystemTime(t0 + 3_600_000);
    expect((await w.getWeather(1, 1))?.temp).toBe(25);
    vi.setSystemTime(t0 + 4 * 3_600_000);
    expect(await w.getWeather(1, 1)).toBeNull();
    vi.useRealTimers();
  });
});

describe("Hinweis an die Eltern", () => {
  it("nennt die gestörten Verbindungen erst, wenn der Ausfall anhält", async () => {
    const { getDb } = await import("@/db");
    const s = await import("@/db/schema");
    const { getProblems } = await import("@/lib/health");
    const db = getDb();
    db.update(s.bringAccounts).set({ status: "ok" }).run();
    db.update(s.bringLinks).set({ lastError: null }).run();
    db.update(s.calendarSources).set({ lastError: "x", lastSyncedAt: Date.now() }).run();
    expect(getProblems(familyId)).toEqual([]);
    db.update(s.calendarSources).set({ lastSyncedAt: Date.now() - 3 * 3_600_000 }).run();
    expect(getProblems(familyId).map((p) => p.key)).toEqual(["google"]);
  });
});

describe("Fehlertexte", () => {
  it("übersetzt technische Fehler und unlesbare Schlüssel", async () => {
    const { explain } = await import("@/lib/errors");
    const { decrypt } = await import("@/lib/secret");
    expect(explain(Object.assign(new Error("x"), { code: "ENOSPC" }), "Die Sicherung")).toMatch(/kein Platz/);
    expect(explain(new DOMException("t", "TimeoutError"), "Mealie")).toMatch(/antwortet nicht/);
    let caught: unknown;
    try { decrypt("e1.AAAAAAAAAAAAAAAA.AAAAAAAAAAAAAAAAAAAAAA.AAAA"); } catch (e) { caught = e; }
    expect(explain(caught, "x")).toMatch(/APP_SECRET/);
  });
});
