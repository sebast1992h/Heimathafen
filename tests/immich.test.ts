import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { buildFilter, cleanPick, EMPTY_PICK, hasSource, immichUrl, missingRights, NEEDED, tooManyRights, versionOk } from "@/lib/immich-core";
import { photoKey, pickOfDay } from "@/lib/immich-key";

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "hh-immich-"));
let ctx: Record<string, unknown> | null = null;
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirect"); } }));
vi.mock("@/lib/auth", async (orig) => ({ ...(await orig<object>()), getContext: async () => ctx }));

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const A = id(1), B = id(2), P = id(3), Q = id(4);

describe("Auswahl", () => {
  it("verwirft Unbekanntes und lässt Ausschließen vorgehen", () => {
    const p = cleanPick({ albums: [A, "x", A, B], people: [P], notAlbums: [B], notPeople: "nein", favorites: "ja", period: "toString", limit: 9999, from: "2020-01-01" });
    expect(p).toEqual({ ...EMPTY_PICK, albums: [A], people: [P], notAlbums: [B], limit: 500 });
    expect(cleanPick(null)).toEqual(EMPTY_PICK);
    expect(cleanPick({ period: "custom", from: "2024-13-40", to: "2024-02-01" })).toMatchObject({ from: "", to: "2024-02-01" });
  });
  it("braucht eine Quelle: ein Zeitraum oder Ausschluss allein zeigt nichts", () => {
    expect(hasSource(cleanPick({ period: "2", notPeople: [P] }))).toBe(false);
    expect(hasSource(cleanPick({ favorites: true }))).toBe(true);
  });
  it("baut den Filter: Quellen ergänzen sich, Ausschluss und Zeitraum gelten für alle", () => {
    expect(buildFilter(cleanPick({ albums: [A], favorites: true, people: [P], notAlbums: [B], notPeople: [Q], period: "2" }), "2026-12-29")).toEqual({
      type: { eq: "IMAGE" }, trashedAt: { eq: null },
      or: [
        { albumIds: { any: [A] }, visibility: { in: ["timeline", "archive"] } },
        { isFavorite: { eq: true }, visibility: { eq: "timeline" } },
        { personIds: { any: [P] }, visibility: { eq: "timeline" } },
      ],
      takenAt: { gte: "2024-12-29T00:00:00.000Z" }, albumIds: { none: [B] }, personIds: { none: [Q] },
    });
    expect(buildFilter(cleanPick({ favorites: true, period: "1" }), "2028-02-29")).toMatchObject({ takenAt: { gte: "2027-02-28T00:00:00.000Z" } });
    expect(buildFilter(cleanPick({ favorites: true }), "2026-12-29")).not.toHaveProperty("takenAt");
  });
  it("lost jeden Tag neu aus, am selben Tag gleich", () => {
    const all = Array.from({ length: 300 }, (_, i) => ({ id: id(i) }));
    const d1 = pickOfDay(all, "2026-12-29", 50), again = pickOfDay([...all].reverse(), "2026-12-29", 50);
    expect(d1).toHaveLength(50); expect(again).toEqual(d1);
    expect(pickOfDay(all, "2026-12-30", 50)).not.toEqual(d1);
    expect(pickOfDay(all.slice(0, 5), "x", 50)).toHaveLength(5);
  });
});

describe("Verbindung", () => {
  it("Adresse, Version und Rechte", () => {
    expect(immichUrl("192.168.1.20:2283/api/")).toBe("http://192.168.1.20:2283");
    expect(immichUrl("https://fotos.example.de/")).toBe("https://fotos.example.de");
    expect([versionOk(3, 1), versionOk(3, 2), versionOk(4, 0), versionOk(2, 9)]).toEqual([false, true, true, false]);
    expect(missingRights(["album.read", "asset.view"])).toEqual(["asset.read", "person.read"]);
    expect(missingRights(["all"])).toEqual([]);
    expect(tooManyRights([...NEEDED])).toBe(false); expect(tooManyRights([...NEEDED, "asset.delete"])).toBe(true); expect(tooManyRights(["all"])).toBe(true);
  });
});

// ---- Abgleich gegen ein nachgebildetes Immich ----
let mode = "ok", assets: { id: string; updatedAt: string }[] = [], albums = [A, B], fetched: string[] = [], jpg: Buffer, base = "", version = { major: 4, minor: 0, patch: 1 }, rights: string[] = [...NEEDED];
const srv = http.createServer((q, r) => {
  const send = (c: number, b: unknown, h = {}) => { r.writeHead(c, { "content-type": "application/json", ...h }); r.end(JSON.stringify(b)); };
  const u = new URL(q.url!, "http://x");
  let body = "";
  q.on("data", (d) => (body += d)).on("end", () => {
    if (mode === "html") { r.writeHead(200, { "content-type": "text/html" }); return r.end("<html>"); }
    if (mode === "redirect") return send(301, {}, { location: "https://fotos.example.de/api/x" });
    if (u.pathname === "/api/server/version") return send(200, version);
    if (q.headers["x-api-key"] !== "geheim") return send(401, {});
    if (u.pathname === "/api/api-keys/me") return send(200, { permissions: rights });
    if (u.pathname === "/api/albums") return send(200, albums.map((a) => ({ id: a, albumName: `Album ${a.slice(-1)}`, assetCount: 3, albumThumbnailAssetId: null })));
    if (u.pathname === "/api/people") return send(200, { people: [{ id: P, name: "Mia" }, { id: Q, name: "" }], hasNextPage: false });
    if (u.pathname === "/api/search/metadata") {
      const { cursor } = JSON.parse(body) as { cursor?: string }; // zwei Fotos je Seite, damit das Blättern geprüft wird
      const at = Number(cursor ?? 0);
      return send(200, { assets: { items: assets.slice(at, at + 2), nextCursor: at + 2 < assets.length ? String(at + 2) : null } });
    }
    if (u.pathname.endsWith("/thumbnail")) {
      fetched.push(u.pathname.split("/")[3] + u.search);
      if (mode === "noimages") return send(500, {});
      r.writeHead(200, { "content-type": "image/jpeg" }); return r.end(jpg);
    }
    send(404, {});
  });
});
const at = (n: number, v = "1") => ({ id: id(100 + n), updatedAt: v });
let I: typeof import("@/lib/immich"), X: typeof import("@/app/immich-actions"), S: typeof import("@/lib/settings");
const files = () => { try { return fs.readdirSync(path.join(process.env.DATA_DIR!, "frame-cache", "immich")).sort(); } catch { return []; } };
const keys = (l: { id: string; updatedAt: string }[]) => l.map(photoKey).sort();
const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };

beforeAll(async () => {
  await new Promise<void>((ok) => srv.listen(0, ok));
  base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`;
  jpg = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: "teal" } }).withExif({ IFD0: { Copyright: "geheim" } }).jpeg().toBuffer();
  const { getDb } = await import("@/db");
  (getDb() as unknown as { $client: import("better-sqlite3").Database }).$client.exec("insert into families (id, name, created_at) values (1, 'Test', 0); insert into users (id, family_id, name, role, created_at) values (1, 1, 'Mama', 'admin', 0)");
  I = await import("@/lib/immich"); X = await import("@/app/immich-actions"); S = await import("@/lib/settings");
});
afterAll(() => { srv.close(); });
beforeEach(async () => {
  mode = "ok"; fetched = []; albums = [A, B]; assets = [at(1), at(2), at(3)]; version = { major: 4, minor: 0, patch: 1 }; rights = [...NEEDED];
  ctx = { user: { id: 1, role: "admin" }, family: { id: 1 }, tz: "Europe/Berlin", isDisplay: false, canEdit: true };
  I.clearImmich(); await I.syncImmich();
  I.saveImmichConfig({ url: base, key: "geheim" }, { version: "4.0.1", broad: false });
  I.saveImmichPick(cleanPick({ albums: [A] }));
});

describe("Abgleich", () => {
  it("lädt alle Seiten, verkleinert, entfernt Metadaten und nimmt den Zuschnitt aus Immich", async () => {
    await I.syncImmich();
    expect(I.immichPhotos().sort()).toEqual(keys(assets));
    expect(I.immichState()).toMatchObject({ total: 3, error: null, todo: 0 });
    expect(fetched.every((f) => f.includes("size=preview") && f.includes("edited=true"))).toBe(true);
    const m = await sharp(I.readImmichPhoto(I.immichPhotos()[0])!).metadata();
    expect([m.format, m.width, m.height, m.exif]).toEqual(["webp", 1800, 1200, undefined]);
  });
  it("lädt beim nächsten Mal nur Neues und Geändertes, Entferntes verschwindet samt Datei", async () => {
    await I.syncImmich();
    fetched = []; assets = [at(1), at(2, "2"), at(4)];
    await I.syncImmich();
    expect(fetched).toHaveLength(2);
    expect(I.immichPhotos().sort()).toEqual(keys(assets));
    expect(files()).toEqual(keys(assets).map((k) => `${k}.webp`));
  });
  it("behält die Fotos, wenn Immich ausfällt, und meldet es", async () => {
    await I.syncImmich();
    const before = I.immichPhotos();
    for (const [m, msg] of [["html", /antwortet nicht Immich/], ["redirect", /https:\/\/fotos\.example\.de eintragen/]] as const) {
      mode = m; await I.syncImmich();
      expect(I.immichPhotos()).toEqual(before); expect(I.immichState().error).toMatch(msg);
    }
    mode = "noimages"; assets = [at(1), at(7)]; await I.syncImmich();
    expect(I.immichPhotos()).toEqual(keys([at(1)])); expect(I.immichState().error).toMatch(/Fehler 500/);
    mode = "ok"; await I.syncImmich();
    expect(I.immichPhotos().sort()).toEqual(keys(assets)); expect(I.immichState().error).toBeNull();
  });
  it("Ein gelöschtes Album fällt weg; fehlt etwas Ausgeschlossenes, ändert sich nichts", async () => {
    I.saveImmichPick(cleanPick({ albums: [A, B] })); await I.syncImmich();
    albums = [A]; await I.syncImmich();
    expect(I.immichState().error).toMatch(/Teil der Auswahl/); expect(I.immichPhotos()).toHaveLength(3);
    I.saveImmichPick(cleanPick({ albums: [A], notPeople: [Q] })); assets = [at(9)]; await I.syncImmich();
    expect(I.immichState().error).toMatch(/ausgeschlossene/); expect(I.immichPhotos()).toHaveLength(3);
  });
  it("Neue Auswahl während des Ladens beginnt von vorn", async () => {
    assets = Array.from({ length: 30 }, (_, i) => at(i));
    const first = I.syncImmich();
    await new Promise((ok) => setTimeout(ok, 40));
    assets = [at(50)];
    await Promise.all([first, I.syncImmich()]);
    expect(I.immichPhotos()).toEqual(keys(assets)); expect(files()).toHaveLength(1);
  });
  it("Trennen löscht Schlüssel und Fotos und stellt auf hochgeladene Fotos zurück", async () => {
    S.setSetting("frame_source", "immich"); await I.syncImmich();
    expect(await X.disconnectImmich()).toEqual({ ok: true });
    expect([I.immichConfig(), I.immichPhotos(), files(), S.getSetting("frame_source")]).toEqual([null, [], [], "upload"]);
  });
});

describe("Aktionen", () => {
  it("prüft Schlüssel, Rechte und Version vor dem Speichern", async () => {
    I.clearImmich();
    expect(await X.saveImmichSettings(form({ url: base, key: "falsch" }))).toMatchObject({ error: expect.stringMatching(/abgelehnt/) });
    rights = ["album.read"];
    expect(await X.saveImmichSettings(form({ url: base, key: "geheim" }))).toMatchObject({ error: expect.stringMatching(/fehlen die Rechte asset\.read, asset\.view, person\.read/) });
    version = { major: 2, minor: 7, patch: 0 };
    expect(await X.saveImmichSettings(form({ url: base, key: "geheim" }))).toMatchObject({ error: expect.stringMatching(/3\.2 oder neuer, gefunden wurde 2\.7\.0/) });
    expect(I.immichConfig()).toBeNull();
    version = { major: 4, minor: 0, patch: 1 }; rights = ["all"];
    expect(await X.saveImmichSettings(form({ url: `${base}/api`, key: "geheim" }))).toEqual({ ok: true });
    expect(I.immichConfig()).toEqual({ url: base, key: "geheim" }); expect(I.immichInfo().broad).toBe(true);
    expect(S.getSetting("immich_key")).not.toContain("geheim");
  });
  it("schickt den gespeicherten Schlüssel nicht an eine neue Adresse", async () => {
    expect(await X.saveImmichSettings(form({ url: "http://127.0.0.1:1", key: "" }))).toMatchObject({ error: expect.stringMatching(/neu eintragen/) });
  });
  it("gesperrt geht nichts, verbinden darf nur der Admin", async () => {
    ctx = { ...ctx, canEdit: false };
    for (const r of [await X.immichChoices(), await X.previewImmichPhotos(EMPTY_PICK), await X.saveImmichPhotos(EMPTY_PICK), await X.saveImmichSettings(form({})), await X.disconnectImmich()]) expect(r).toHaveProperty("locked", true);
    ctx = { ...ctx, canEdit: true, user: { id: 1, role: "parent" } };
    expect(await X.saveImmichSettings(form({ url: base, key: "geheim" }))).toHaveProperty("error");
  });
  it("speichert die Auswahl und macht Immich zur Quelle, ohne Quelle nicht", async () => {
    expect(await X.saveImmichPhotos({ ...EMPTY_PICK, period: "2" })).toHaveProperty("error");
    expect(await X.saveImmichPhotos({ ...EMPTY_PICK, favorites: true })).toEqual({ ok: true });
    expect(S.getSetting("frame_source")).toBe("immich"); expect(I.getImmichPick().favorites).toBe(true);
    await I.syncImmich();
  });
  it("Vorschau zählt und nennt nur Personen mit Namen", async () => {
    expect(await X.previewImmichPhotos({ ...EMPTY_PICK, albums: [A] })).toMatchObject({ total: 3, more: false, thumbs: [expect.stringMatching(/^data:image\/webp/), expect.any(String), expect.any(String)] });
    expect(await X.immichChoices()).toMatchObject({ people: [{ id: P, name: "Mia" }] });
  });
});
