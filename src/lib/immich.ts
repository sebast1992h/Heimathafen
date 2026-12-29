import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { DATA_DIR, getDb } from "@/db";
import { families } from "@/db/schema";
import { auditOff } from "./audit-context";
import { nowIn } from "./dates";
import { explain, UserError } from "./errors";
import { buildFilter, cleanPick, hasSource, isUuid, MIN_VERSION, missingRights, tooManyRights, versionOk, type ImmichPick } from "./immich-core";
import { isPhotoKey, photoKey, pickOfDay } from "./immich-key";
import { decrypt, encrypt } from "./secret";
import { deleteSetting, getSetting, setSetting } from "./settings";

export type ImmichConfig = { url: string; key: string };
export type ImmichChoice = { id: string; name: string; count?: number; cover?: boolean };
/** Stand des letzten Abgleichs. todo > 0: gerade werden noch Fotos geladen. */
export type ImmichState = { at: string | null; total: number; error: string | null; done: number; todo: number };

// ---- Verbindung ----
export function immichConfig(): ImmichConfig | null {
  const url = getSetting("immich_url"), key = getSetting("immich_key");
  if (!url || !key) return null;
  try { return { url, key: decrypt(key) }; } catch { return null; }
}
export const immichInfo = () => ({ version: getSetting("immich_version"), broad: getSetting("immich_broad") === "1" });
export function saveImmichConfig(c: ImmichConfig, info: { version: string; broad: boolean }) {
  setSetting("immich_url", c.url);
  setSetting("immich_key", encrypt(c.key));
  setSetting("immich_version", info.version);
  setSetting("immich_broad", info.broad ? "1" : "0");
}
export function clearImmich() {
  for (const k of ["immich_url", "immich_key", "immich_version", "immich_broad", "immich_pick", "immich_photos", "immich_state"]) deleteSetting(k);
  if (getSetting("frame_source") === "immich") setSetting("frame_source", "upload");
  run.gen++; // ein laufender Abgleich hört auf
  fs.rmSync(cacheDir(), { recursive: true, force: true });
}

const WRONG = "Unter dieser Adresse antwortet nicht Immich, wie erwartet. Bitte Adresse und Port prüfen.";

async function call(c: ImmichConfig, p: string, o: { body?: unknown; ms?: number } = {}): Promise<Response> {
  let r: Response;
  try {
    r = await fetch(`${c.url}/api${p}`, {
      method: o.body ? "POST" : "GET", body: o.body ? JSON.stringify(o.body) : undefined,
      redirect: "manual", // sonst ginge der Schlüssel an die neue Adresse mit
      headers: { "x-api-key": c.key, accept: "*/*", ...(o.body ? { "content-type": "application/json" } : {}) }, signal: AbortSignal.timeout(o.ms ?? 15_000),
    });
  } catch (e) {
    const code = (e as { cause?: { code?: string } })?.cause?.code ?? "";
    if (/CERT|SELF_SIGNED|TLS|SSL/.test(code)) throw e; // explain() nennt das Zertifikat
    throw new UserError(`Immich unter ${c.url} ist nicht erreichbar. Adresse und Port prüfen.`);
  }
  if (r.status >= 300 && r.status < 400) {
    let to = "";
    try { to = new URL(r.headers.get("location") ?? "", c.url).origin; } catch { /* ohne Ziel */ }
    throw new UserError(`Immich leitet auf eine andere Adresse um.${to ? ` Bitte ${to} eintragen.` : ""}`);
  }
  if (r.status === 401) throw new UserError("Immich hat den API-Schlüssel abgelehnt. Bitte in Immich einen neuen erzeugen und unter Verbindungen eintragen.");
  if (r.status === 403) throw new UserError("Dem API-Schlüssel fehlen Rechte. Bitte in Immich album.read, asset.read, asset.view und person.read anhaken.");
  if (r.status === 404) throw new UserError(WRONG);
  if (!r.ok) {
    console.error(`[immich] ${p.split("?")[0]} -> ${r.status} ${(await r.text().catch(() => "")).slice(0, 300)}`);
    throw new UserError(`Immich antwortet mit Fehler ${r.status}.`);
  }
  return r;
}
async function json<T>(c: ImmichConfig, p: string, o?: { body?: unknown; ms?: number }): Promise<T> {
  const r = await call(c, p, o);
  try { return (await r.json()) as T; } catch { throw new UserError(WRONG); }
}

/** Prüft Adresse, Version und Rechte des Schlüssels. */
export async function immichTest(c: ImmichConfig): Promise<{ version: string; broad: boolean }> {
  const v = await json<{ major?: number; minor?: number; patch?: number }>(c, "/server/version");
  if (typeof v?.major !== "number" || typeof v.minor !== "number") throw new UserError(WRONG);
  const version = `${v.major}.${v.minor}.${v.patch ?? 0}`;
  if (!versionOk(v.major, v.minor)) throw new UserError(`Heimathafen braucht Immich ${MIN_VERSION} oder neuer, gefunden wurde ${version}. Bitte Immich aktualisieren.`);
  const me = await json<{ permissions?: string[] }>(c, "/api-keys/me");
  if (!Array.isArray(me?.permissions)) throw new UserError(WRONG);
  const missing = missingRights(me.permissions);
  if (missing.length) throw new UserError(`Dem API-Schlüssel ${missing.length === 1 ? "fehlt das Recht" : "fehlen die Rechte"} ${missing.join(", ")}. Bitte in Immich ergänzen.`);
  return { version, broad: tooManyRights(me.permissions) };
}

// ---- Auswahl ----
export async function immichAlbums(c: ImmichConfig): Promise<ImmichChoice[]> {
  const a = await json<{ id: string; albumName: string; assetCount: number; albumThumbnailAssetId: string | null }[]>(c, "/albums");
  if (!Array.isArray(a)) throw new UserError(WRONG);
  return a.filter((x) => isUuid(x?.id)).map((x) => ({ id: x.id, name: String(x.albumName || "Ohne Namen"), count: Number(x.assetCount) || 0, cover: !!x.albumThumbnailAssetId }))
    .sort((x, y) => x.name.localeCompare(y.name, "de"));
}
/** Nur Personen mit Namen; verborgene nennt Immich von sich aus nicht. */
export async function immichPeople(c: ImmichConfig): Promise<ImmichChoice[]> {
  const out: ImmichChoice[] = [];
  for (let page = 1; page <= 10; page++) {
    const r = await json<{ people?: { id: string; name: string }[]; hasNextPage?: boolean }>(c, `/people?size=500&page=${page}`);
    if (!Array.isArray(r?.people)) throw new UserError(WRONG);
    for (const p of r.people) if (isUuid(p.id) && p.name) out.push({ id: p.id, name: p.name, cover: true });
    if (!r.hasNextPage) break;
  }
  return out.sort((x, y) => x.name.localeCompare(y.name, "de"));
}

export function getImmichPick(): ImmichPick {
  try { return cleanPick(JSON.parse(getSetting("immich_pick") ?? "{}")); } catch { return cleanPick({}); }
}
export const saveImmichPick = (p: ImmichPick) => setSetting("immich_pick", JSON.stringify(p));

type Asset = { id: string; updatedAt: string };
const PAGE = 1000;
/** Alle passenden Fotos, neueste zuerst. */
async function matching(c: ImmichConfig, p: ImmichPick, today: string, maxPages: number): Promise<{ items: Asset[]; more: boolean }> {
  const items: Asset[] = [], filter = buildFilter(p, today);
  let cursor: string | null = null;
  for (let i = 0; i < maxPages; i++) {
    const r: { assets?: { items?: Asset[]; nextCursor?: string | null } } = await json(c, "/search/metadata", { body: { filter, size: PAGE, ...(cursor ? { cursor } : {}) }, ms: 60_000 });
    if (!Array.isArray(r?.assets?.items)) throw new UserError(WRONG);
    for (const a of r.assets.items) if (isUuid(a.id)) items.push({ id: a.id, updatedAt: String(a.updatedAt) });
    cursor = r.assets.nextCursor ?? null;
    if (!cursor) return { items, more: false };
  }
  return { items, more: true };
}

const today = () => nowIn(getDb().select().from(families).get()?.timezone ?? "Europe/Berlin");
// edited=true: sonst liefert Immich das Original ohne den dort gemachten Zuschnitt
const image = async (c: ImmichConfig, id: string, size: "preview" | "thumbnail") =>
  Buffer.from(await (await call(c, `/assets/${id}/thumbnail?size=${size}&edited=true`, { ms: 30_000 })).arrayBuffer());

/** Anzahl und ein paar Beispiele für eine noch nicht gespeicherte Auswahl. */
export async function immichPreview(c: ImmichConfig, p: ImmichPick): Promise<{ total: number; more: boolean; thumbs: string[] }> {
  if (!hasSource(p)) return { total: 0, more: false, thumbs: [] };
  const day = today().date;
  const { items, more } = await matching(c, p, day, 5);
  const sample = pickOfDay(items, day, 12);
  const thumbs = await Promise.all(sample.map(async (a) => {
    try { return `data:image/webp;base64,${(await sharp(await image(c, a.id, "thumbnail")).rotate().resize(200, 200, { fit: "cover" }).webp({ quality: 70 }).toBuffer()).toString("base64")}`; } catch { return ""; }
  }));
  return { total: items.length, more, thumbs: thumbs.filter(Boolean) };
}

/** Titelbild eines Albums oder Gesicht einer Person, klein, für die Auswahl. */
export async function immichCover(c: ImmichConfig, kind: "album" | "person", id: string): Promise<Buffer | null> {
  let buf: Buffer;
  if (kind === "person") buf = Buffer.from(await (await call(c, `/people/${id}/thumbnail`)).arrayBuffer());
  else {
    const a = await json<{ albumThumbnailAssetId?: string | null }>(c, `/albums/${id}`);
    if (!isUuid(a?.albumThumbnailAssetId)) return null;
    buf = await image(c, a.albumThumbnailAssetId, "thumbnail");
  }
  return sharp(buf).rotate().resize(200, 200, { fit: "cover" }).webp({ quality: 75 }).toBuffer();
}

// ---- Zwischenspeicher: der Fotorahmen zeigt nur, was hier liegt, und läuft deshalb auch ohne Immich weiter ----
const cacheDir = () => path.join(DATA_DIR, "frame-cache", "immich");
const file = (key: string) => path.join(cacheDir(), `${key}.webp`);

export function immichPhotos(): string[] {
  try { const v = JSON.parse(getSetting("immich_photos") ?? "[]"); return Array.isArray(v) ? v.filter(isPhotoKey) : []; } catch { return []; }
}
export function readImmichPhoto(key: string): Buffer | null {
  if (!isPhotoKey(key)) return null;
  try { return fs.readFileSync(file(key)); } catch { return null; }
}
export function immichState(): ImmichState {
  const s: ImmichState = { at: null, total: 0, error: null, done: 0, todo: 0 };
  try { return { ...s, ...JSON.parse(getSetting("immich_state") ?? "{}") }; } catch { return s; }
}
const setState = (s: Partial<ImmichState>) => setSetting("immich_state", JSON.stringify({ ...immichState(), ...s }));
const publish = (keys: string[]) => { const v = JSON.stringify(keys); if (v !== getSetting("immich_photos")) setSetting("immich_photos", v); };

const g = globalThis as unknown as { __hhImmich?: { gen: number; busy: Promise<void> | null } };
const run = (g.__hhImmich ??= { gen: 0, busy: null });

/** Gleicht im Hintergrund ab. Läuft schon einer, bricht er ab und beginnt mit der neuen Auswahl von vorn. */
export function syncImmich(): Promise<void> {
  run.gen++;
  return (run.busy ??= auditOff(async () => {
    try {
      let gen: number;
      do { gen = run.gen; await syncOnce(() => gen !== run.gen); } while (gen !== run.gen);
    } finally { run.busy = null; }
  }));
}

const MAX_PAGES = 20;
async function syncOnce(stale: () => boolean) {
  const c = immichConfig(), pick = getImmichPick();
  if (!c) return;
  const now = today();
  try {
    if (!hasSource(pick)) { publish([]); prune([]); setState({ at: stamp(now), total: 0, error: null, done: 0, todo: 0 }); return; }
    const note = await checkPick(c, pick);
    const { items } = await matching(c, pick, now.date, MAX_PAGES);
    if (stale()) return;
    const chosen = pickOfDay(items, now.date, pick.limit);
    const allowed = new Set(items.map(photoKey)), have = (k: string) => fs.existsSync(file(k));
    // Was nicht mehr passt, verschwindet sofort. Der Rest bleibt, bis die neuen Fotos da sind.
    const old = immichPhotos().filter((k) => allowed.has(k) && have(k));
    const todo = chosen.filter((a) => !have(photoKey(a)));
    const ready = () => [...new Set([...old, ...chosen.map(photoKey).filter(have)])];
    publish(ready());
    setState({ total: items.length, error: null, done: 0, todo: todo.length });
    fs.mkdirSync(cacheDir(), { recursive: true });
    let next = 0, done = 0, bad = 0, lastErr: unknown = null;
    await Promise.all(Array.from({ length: 3 }, async () => {
      while (next < todo.length && !stale() && !(bad >= 10 && done === 0)) {
        const a = todo[next++];
        try { await store(c, a, stale); done++; } catch (e) { bad++; lastErr = e; }
        if (!stale() && (done + bad) % 25 === 0) { publish(ready()); setState({ done: done + bad }); }
      }
    }));
    if (stale()) return;
    const got = chosen.map(photoKey).filter(have);
    const failed = bad > 0 && done === 0;
    const final = failed ? ready() : got;
    publish(final); prune(final);
    setState({ at: stamp(now), done: 0, todo: 0, error: failed ? explain(lastErr, "Immich") : note });
  } catch (e) {
    if (!stale()) setState({ done: 0, todo: 0, error: explain(e, "Immich") });
  }
}
const stamp = (n: { date: string; time: string }) => `${n.date.slice(8)}.${n.date.slice(5, 7)}., ${n.time}`;

/** Gibt es alles Ausgewählte noch? Verschwundene Quellen fallen weg; fehlt etwas Ausgeschlossenes, wird lieber nichts geändert. */
async function checkPick(c: ImmichConfig, p: ImmichPick): Promise<string | null> {
  let gone = 0, lost = 0;
  if (p.albums.length || p.notAlbums.length) {
    const have = new Set((await immichAlbums(c)).map((a) => a.id));
    gone += p.albums.length - (p.albums = p.albums.filter((x) => have.has(x))).length;
    lost += p.notAlbums.filter((x) => !have.has(x)).length;
  }
  if (p.people.length || p.notPeople.length) {
    const have = new Set((await immichPeople(c)).map((a) => a.id));
    gone += p.people.length - (p.people = p.people.filter((x) => have.has(x))).length;
    lost += p.notPeople.filter((x) => !have.has(x)).length;
  }
  if (lost) throw new UserError("Ein ausgeschlossenes Album oder eine ausgeschlossene Person gibt es in Immich nicht mehr. Es bleibt bei den bisherigen Fotos, bis du die Auswahl neu speicherst.");
  if (gone && !hasSource(p)) throw new UserError("Das Ausgewählte gibt es in Immich nicht mehr. Bitte die Auswahl neu speichern.");
  return gone ? "Ein Teil der Auswahl gibt es in Immich nicht mehr. Bitte die Auswahl prüfen." : null;
}

async function store(c: ImmichConfig, a: Asset, stale: () => boolean) {
  const out = await sharp(await image(c, a.id, "preview"), { failOn: "none", limitInputPixels: 100_000_000 })
    .rotate().resize({ width: 1920, height: 1200, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer(); // ohne Metadaten
  if (stale()) return;
  const f = file(photoKey(a));
  fs.writeFileSync(`${f}.tmp`, out);
  fs.renameSync(`${f}.tmp`, f);
}
function prune(keep: string[]) {
  const names = new Set(keep.map((k) => `${k}.webp`));
  try { for (const n of fs.readdirSync(cacheDir())) if (!names.has(n)) fs.rmSync(path.join(cacheDir(), n), { force: true }); } catch { /* noch kein Ordner */ }
}
