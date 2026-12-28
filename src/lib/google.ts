import { auditOff } from "./audit-context";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { calendarSources, extEvents, families, googleAccounts } from "@/db/schema";
import { decrypt, encrypt } from "./secret";
import { getSetting, setSetting } from "./settings";
import { toSegments } from "./gtime";
import { explain, UserError } from "./errors";

// Die Adressen sind überschreibbar, damit die Anbindung ohne echtes Google getestet werden kann.
const AUTH_URL = () => process.env.GOOGLE_AUTH_URL ?? "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = () => process.env.GOOGLE_TOKEN_URL ?? "https://oauth2.googleapis.com/token";
const REVOKE_URL = () => process.env.GOOGLE_REVOKE_URL ?? "https://oauth2.googleapis.com/revoke";
const API_URL = () => process.env.GOOGLE_API_URL ?? "https://www.googleapis.com/calendar/v3";

// Lesen und Schreiben von Terminen (calendar.events) plus die Kalenderliste. Ältere, nur lesende Verbindungen bleiben nutzbar.
export const SCOPES = "openid email https://www.googleapis.com/auth/calendar.calendarlist.readonly https://www.googleapis.com/auth/calendar.events";
export const CAL_SCOPE = "https://www.googleapis.com/auth/calendar.events";
export const accountCanWrite = (acc: { scope: string | null }) => (acc.scope ?? "").includes("calendar.events");
export const baseUrl = () => (process.env.BASE_URL ?? "http://localhost:3010").replace(/\/$/, "");
export const redirectUri = () => `${baseUrl()}/api/google/callback`;

type Account = typeof googleAccounts.$inferSelect;
export class ReconnectError extends UserError {}

// ---------- Zugangsdaten des OAuth-Clients ----------
export function getCredentials(): { clientId: string; clientSecret: string; fromEnv: boolean } | null {
  const id = process.env.GOOGLE_CLIENT_ID, secret = process.env.GOOGLE_CLIENT_SECRET;
  if (id && secret) return { clientId: id, clientSecret: secret, fromEnv: true };
  const dbId = getSetting("google_client_id"), dbSecret = getSetting("google_client_secret");
  if (!dbId || !dbSecret) return null;
  try {
    return { clientId: dbId, clientSecret: decrypt(dbSecret), fromEnv: false };
  } catch {
    return null;
  }
}
export function saveCredentials(clientId: string, clientSecret: string) {
  setSetting("google_client_id", clientId);
  setSetting("google_client_secret", encrypt(clientSecret));
}

// ---------- OAuth ----------
export function authUrl(state: string, loginHint?: string | null): string {
  const c = getCredentials()!;
  const u = new URL(AUTH_URL());
  const q: Record<string, string> = {
    client_id: c.clientId, redirect_uri: redirectUri(), response_type: "code", scope: SCOPES,
    access_type: "offline", prompt: "consent", state,
  };
  if (loginHint) q.login_hint = loginHint;
  for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v);
  return u.toString();
}

async function postForm(url: string, body: Record<string, string>) {
  const r = await fetch(url, {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body), signal: AbortSignal.timeout(15_000),
  });
  const json = (await r.json().catch(() => ({}))) as Record<string, any>;
  return { ok: r.ok, status: r.status, json };
}

/** Antwort der Anmelde-Schnittstelle in einen verständlichen Satz übersetzen. */
function authError(r: { status: number; json: Record<string, any> }): UserError {
  const code = r.json.error;
  if (code === "invalid_client" || code === "unauthorized_client")
    return new UserError("Google lehnt die Zugangsdaten ab. Bitte Client-ID und Client-Secret unter Verwaltung → Verbindungen prüfen.");
  if (code === "redirect_uri_mismatch") return new UserError(`In der Google Cloud Console fehlt die Weiterleitungs-URI ${redirectUri()}.`);
  if (code === "invalid_grant") return new UserError("Die Anmeldung bei Google ist abgelaufen. Bitte noch einmal verbinden.");
  console.error("[google] Anmeldung:", r.status, code, r.json.error_description);
  return new UserError(`Google antwortet bei der Anmeldung mit Fehler ${r.status}. Bitte später noch einmal versuchen.`);
}

function apiError(status: number): UserError {
  if (status === 401) return new UserError("Google hat die Anmeldung abgelehnt. Bitte das Konto neu verbinden.");
  if (status === 403) return new UserError("Google verweigert den Zugriff. Ist die Google Calendar API im Projekt aktiviert? Sonst das Konto neu verbinden.");
  if (status === 404 || status === 410) return new UserError("Diesen Kalender gibt es bei Google nicht mehr. Bitte unter „Kalender auswählen“ die Kalenderliste neu laden.");
  if (status === 429) return new UserError("Google nimmt gerade keine Anfragen mehr an (zu viele). Heimathafen versucht es später erneut.");
  if (status >= 500) return new UserError("Google hat gerade eine Störung. Heimathafen versucht es später erneut.");
  return new UserError(`Google antwortet mit Fehler ${status}.`);
}

const UNEXPECTED = "Google hat unerwartet geantwortet. An deinen Kalendern wurde nichts geändert.";

export async function exchangeCode(code: string) {
  const c = getCredentials();
  if (!c) throw new UserError("Google ist noch nicht eingerichtet.");
  const r = await postForm(TOKEN_URL(), {
    code, client_id: c.clientId, client_secret: c.clientSecret, redirect_uri: redirectUri(), grant_type: "authorization_code",
  });
  if (!r.ok) throw authError(r);
  return r.json as { access_token: string; refresh_token?: string; id_token?: string; scope?: string; expires_in: number };
}

export function emailFromIdToken(idToken?: string): string | null {
  try {
    const payload = JSON.parse(Buffer.from(idToken!.split(".")[1], "base64url").toString("utf8"));
    return typeof payload.email === "string" ? payload.email.toLowerCase() : null;
  } catch {
    return null;
  }
}

// auf globalThis, damit Server-Aktionen, API-Routen und Zeitplan denselben Zwischenspeicher nutzen
const gt = globalThis as unknown as { __hhTokens?: Map<number, { token: string; exp: number }> };
const tokens = (gt.__hhTokens ??= new Map());
async function accessToken(acc: Account): Promise<string> {
  const hit = tokens.get(acc.id);
  if (hit && hit.exp > Date.now()) return hit.token;
  const c = getCredentials();
  if (!c) throw new UserError("Google ist noch nicht eingerichtet.");
  const r = await postForm(TOKEN_URL(), {
    grant_type: "refresh_token", refresh_token: decrypt(acc.refreshTokenEnc), client_id: c.clientId, client_secret: c.clientSecret,
  });
  if (!r.ok) {
    if (r.json.error === "invalid_grant")
      throw new ReconnectError("Der Google-Zugriff ist abgelaufen oder wurde widerrufen. Bitte neu verbinden.");
    throw authError(r);
  }
  tokens.set(acc.id, { token: r.json.access_token, exp: Date.now() + (Number(r.json.expires_in) - 60) * 1000 });
  return r.json.access_token;
}

async function api(acc: Account, path: string, params: Record<string, string | undefined> = {}) {
  const url = new URL(API_URL() + path);
  for (const [k, v] of Object.entries(params)) if (v !== undefined) url.searchParams.set(k, v);
  const r = await fetch(url, { headers: { authorization: `Bearer ${await accessToken(acc)}` }, signal: AbortSignal.timeout(20_000) });
  if (r.status === 401) tokens.delete(acc.id);
  if (!r.ok) throw apiError(r.status);
  return (await r.json()) as Record<string, any>;
}

// ---------- Kalenderliste ----------
export function refreshCalendarList(accountId: number) {
  return auditOff(() => runRefresh(accountId));
}

async function runRefresh(accountId: number) {
  const db = getDb();
  const acc = db.select().from(googleAccounts).where(eq(googleAccounts.id, accountId)).get();
  if (!acc) return;
  const items: any[] = [];
  let pageToken: string | undefined;
  do {
    const j = await api(acc, "/users/me/calendarList", { minAccessRole: "reader", maxResults: "250", pageToken });
    // Jedes Konto hat mindestens seinen eigenen Kalender: eine leere Liste ist eine kaputte Antwort und löscht nichts
    if (!Array.isArray(j.items) || j.items.some((i: any) => !i?.id)) throw new UserError(UNEXPECTED);
    items.push(...j.items);
    pageToken = j.nextPageToken;
  } while (pageToken);
  if (!items.length) throw new UserError(UNEXPECTED);
  const seen = items.map((i) => String(i.id));
  db.transaction((tx) => {
    for (const i of items) {
      const name = String(i.summaryOverride || i.summary || i.id);
      tx.insert(calendarSources)
        .values({ accountId, googleCalendarId: String(i.id), name, accessRole: i.accessRole ?? null, color: i.backgroundColor ?? null, ownerUserId: acc.ownerUserId })
        .onConflictDoUpdate({ target: [calendarSources.accountId, calendarSources.googleCalendarId], set: { name, accessRole: i.accessRole ?? null, color: i.backgroundColor ?? null } })
        .run();
    }
    const gone = tx.select().from(calendarSources).where(eq(calendarSources.accountId, accountId)).all().filter((s) => !seen.includes(s.googleCalendarId));
    if (gone.length) {
      const ids = gone.map((s) => s.id);
      tx.delete(extEvents).where(inArray(extEvents.sourceId, ids)).run();
      tx.delete(calendarSources).where(inArray(calendarSources.id, ids)).run();
    }
  });
}

// ---------- Termine abgleichen ----------
const DAY = 86_400_000;

/** Holt die Termine eines Kalenders (Zeitfenster -60 bis +400 Tage) und ersetzt den Zwischenspeicher. Gibt eine Fehlermeldung oder null zurück. */
export function syncSource(sourceId: number): Promise<string | null> {
  return auditOff(() => runSource(sourceId));
}

async function runSource(sourceId: number): Promise<string | null> {
  const db = getDb();
  const src = db.select().from(calendarSources).where(eq(calendarSources.id, sourceId)).get();
  const acc = src && db.select().from(googleAccounts).where(eq(googleAccounts.id, src.accountId)).get();
  if (!src || !acc) return null;
  const tz = db.select().from(families).where(eq(families.id, acc.familyId)).get()?.timezone ?? "Europe/Berlin";
  try {
    const rows: (typeof extEvents.$inferInsert)[] = [];
    const timeMin = new Date(Date.now() - 60 * DAY).toISOString();
    const timeMax = new Date(Date.now() + 400 * DAY).toISOString();
    let pageToken: string | undefined;
    do {
      const j = await api(acc, `/calendars/${encodeURIComponent(src.googleCalendarId)}/events`, {
        singleEvents: "true", orderBy: "startTime", showDeleted: "false", maxResults: "2500", timeMin, timeMax, pageToken,
        fields: "kind,nextPageToken,items(id,status,summary,location,start,end,eventType,attendees(self,responseStatus))",
      });
      // Leere Kalender dürfen "items" weglassen, dann muss die Antwort sich aber als Terminliste ausweisen
      if (j.items === undefined ? j.kind !== "calendar#events" : !Array.isArray(j.items) || j.items.some((i: any) => !i?.id)) throw new UserError(UNEXPECTED);
      for (const it of (j.items ?? []) as any[]) {
        if (it.status === "cancelled" || it.eventType === "workingLocation" || it.eventType === "focusTime") continue;
        if ((it.attendees ?? []).some((a: any) => a.self && a.responseStatus === "declined")) continue;
        for (const seg of toSegments(tz, it.start ?? {}, it.end ?? {}))
          rows.push({
            sourceId,
            googleId: String(it.id),
            rawTitle: String(it.summary ?? "").trim() || "(Ohne Titel)",
            ...seg,
            eventType: typeof it.eventType === "string" ? it.eventType : null,
            location: it.location ?? null,
          });
      }
      pageToken = j.nextPageToken;
    } while (pageToken);
    db.transaction((tx) => {
      tx.delete(extEvents).where(eq(extEvents.sourceId, sourceId)).run();
      for (let i = 0; i < rows.length; i += 400) tx.insert(extEvents).values(rows.slice(i, i + 400)).run();
      tx.update(calendarSources).set({ lastSyncedAt: Date.now(), lastError: null }).where(eq(calendarSources.id, sourceId)).run();
      tx.update(googleAccounts).set({ status: "ok", lastError: null }).where(eq(googleAccounts.id, acc.id)).run();
    });
    return null;
  } catch (e) {
    const msg = explain(e, "Google");
    db.update(calendarSources).set({ lastError: msg }).where(eq(calendarSources.id, sourceId)).run();
    if (e instanceof ReconnectError) db.update(googleAccounts).set({ status: "reconnect", lastError: msg }).where(eq(googleAccounts.id, acc.id)).run();
    return msg;
  }
}

export async function syncAccount(accountId: number): Promise<string | null> {
  const sources = getDb().select().from(calendarSources)
    .where(and(eq(calendarSources.accountId, accountId), eq(calendarSources.enabled, true))).all();
  let first: string | null = null;
  for (const s of sources) first ??= await syncSource(s.id);
  return first;
}

let running = false;
export async function syncAll() {
  if (running || !getCredentials()) return;
  running = true;
  try {
    for (const a of getDb().select().from(googleAccounts).all()) await syncAccount(a.id);
  } finally {
    running = false;
  }
}

export async function disconnectAccount(accountId: number) {
  const db = getDb();
  const acc = db.select().from(googleAccounts).where(eq(googleAccounts.id, accountId)).get();
  if (!acc) return;
  try {
    await postForm(REVOKE_URL(), { token: decrypt(acc.refreshTokenEnc) });
  } catch { /* Widerruf ist nur ein Zusatz; lokal wird trotzdem getrennt */ }
  const ids = db.select().from(calendarSources).where(eq(calendarSources.accountId, accountId)).all().map((s) => s.id);
  db.transaction((tx) => {
    if (ids.length) tx.delete(extEvents).where(inArray(extEvents.sourceId, ids)).run();
    tx.delete(calendarSources).where(eq(calendarSources.accountId, accountId)).run();
    tx.delete(googleAccounts).where(eq(googleAccounts.id, accountId)).run();
  });
  tokens.delete(accountId);
}

// ---------- Schreiben ----------
export class WriteError extends UserError {}

type Source = typeof calendarSources.$inferSelect;
export const sourceWritable = (s: Source, a: Account) =>
  accountCanWrite(a) && (s.accessRole === "owner" || s.accessRole === "writer") && s.kind === "regular";

function loadSource(sourceId: number) {
  const db = getDb();
  const src = db.select().from(calendarSources).where(eq(calendarSources.id, sourceId)).get();
  const acc = src && db.select().from(googleAccounts).where(eq(googleAccounts.id, src.accountId)).get();
  if (!src || !acc) throw new WriteError("Der Google-Kalender wurde nicht gefunden.");
  if (!accountCanWrite(acc)) throw new WriteError("Für dieses Google-Konto fehlt der Schreibzugriff. Bitte unter Verwaltung neu verbinden.");
  if (!sourceWritable(src, acc)) throw new WriteError("In diesen Google-Kalender darf nicht geschrieben werden.");
  return { src, acc };
}

async function write(acc: Account, method: "POST" | "PATCH" | "DELETE", path: string, body?: unknown): Promise<Record<string, any> | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const url = new URL(API_URL() + path);
    url.searchParams.set("sendUpdates", "none"); // keine E-Mails an Teilnehmer
    const r = await fetch(url, {
      method, signal: AbortSignal.timeout(20_000),
      headers: { authorization: `Bearer ${await accessToken(acc)}`, ...(body ? { "content-type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (r.status === 401 && attempt === 0) { tokens.delete(acc.id); continue; }
    if (r.status === 403) throw new WriteError("Google verweigert das Schreiben. Bitte das Konto unter Verwaltung neu verbinden und dabei alle Häkchen gesetzt lassen.");
    if (r.status === 404 || r.status === 410) throw new WriteError("Dieser Termin existiert in Google nicht mehr. Bitte abgleichen.");
    if (!r.ok) throw new WriteError(apiError(r.status).message);
    return r.status === 204 ? null : ((await r.json()) as Record<string, any>);
  }
  throw new WriteError("Die Anmeldung bei Google ist fehlgeschlagen.");
}

const calPath = (s: Source) => `/calendars/${encodeURIComponent(s.googleCalendarId)}/events`;

export async function createGoogleEvent(sourceId: number, body: Record<string, unknown>) {
  const { src, acc } = loadSource(sourceId);
  await write(acc, "POST", calPath(src), body);
  await syncSource(sourceId); // gleich anzeigen
}
export async function updateGoogleEvent(sourceId: number, googleId: string, body: Record<string, unknown>) {
  const { src, acc } = loadSource(sourceId);
  await write(acc, "PATCH", `${calPath(src)}/${encodeURIComponent(googleId)}`, body);
  await syncSource(sourceId);
}
export async function deleteGoogleEvent(sourceId: number, googleId: string) {
  const { src, acc } = loadSource(sourceId);
  await write(acc, "DELETE", `${calPath(src)}/${encodeURIComponent(googleId)}`);
  await syncSource(sourceId);
}

// ---------- Ziele für neue Termine ----------
export type WriteTarget = { value: string; label: string };

export function getWriteTargets(familyId: number): { targets: WriteTarget[]; defaultTarget: string } {
  const db = getDb();
  const targets: WriteTarget[] = [{ value: "local", label: "Nur in Heimathafen" }];
  const rows = db.select({ s: calendarSources, a: googleAccounts }).from(calendarSources)
    .innerJoin(googleAccounts, eq(calendarSources.accountId, googleAccounts.id))
    .where(and(eq(googleAccounts.familyId, familyId), eq(calendarSources.enabled, true))).all()
    .filter(({ s, a }) => sourceWritable(s, a));
  for (const { s } of rows) targets.push({ value: `g:${s.id}`, label: `${s.name} (Google)` });
  const saved = getSetting("calendar_write_target");
  const first = rows.find(({ s }) => s.mode === "family");
  const defaultTarget = saved && targets.some((t) => t.value === saved) ? saved : first ? `g:${first.s.id}` : "local";
  return { targets, defaultTarget };
}
