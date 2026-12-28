import { decrypt } from "./secret";
import { UserError } from "./errors";
import type { RemoteItem } from "./bring-plan";
import type { bringAccounts } from "@/db/schema";

// Inoffizielle Schnittstelle der Bring!-App (nicht von Bring! dokumentiert, kann sich ändern).
// Adresse und Kopfzeilen stammen aus den quelloffenen Bibliotheken node-bring-api und bring-api.
const BASE = () => (process.env.BRING_API_URL ?? "https://api.getbring.com/rest").replace(/\/$/, "");
const HEAD = {
  "X-BRING-API-KEY": "cof4Nc6D8saplXjE3h3HXqHH8m7VU2i1Gs0g85Sp",
  "X-BRING-CLIENT": "android",
  "X-BRING-APPLICATION": "bring",
  "X-BRING-COUNTRY": "DE",
};

type Account = typeof bringAccounts.$inferSelect;
type Session = { uuid: string; publicUuid: string; token: string; exp: number; name: string | null };
export class BringAuthError extends UserError {}

const UNEXPECTED = "Bring! hat unerwartet geantwortet. An deinen Listen wurde nichts geändert.";
const httpError = (status: number) => new UserError(`Bring! hat gerade eine Störung (Fehler ${status}). Heimathafen versucht es später erneut.`);

const gs = globalThis as unknown as { __hhBring?: Map<number, Session> };
const sessions = (gs.__hhBring ??= new Map());

async function login(email: string, password: string): Promise<Session> {
  const r = await fetch(`${BASE()}/v2/bringauth`, {
    method: "POST", headers: HEAD, body: new URLSearchParams({ email, password }), signal: AbortSignal.timeout(15_000),
  });
  if (r.status === 401 || r.status === 400) throw new BringAuthError("E-Mail oder Passwort stimmt bei Bring! nicht.");
  if (!r.ok) throw httpError(r.status);
  const j = (await r.json()) as Record<string, any>;
  if (!j.access_token || !j.uuid) throw new UserError(UNEXPECTED);
  return { uuid: String(j.uuid), publicUuid: String(j.publicUuid ?? ""), token: String(j.access_token), exp: Date.now() + (Number(j.expires_in) || 3600) * 1000 - 60_000, name: j.name ?? null };
}

/** Prüft E-Mail und Passwort (beim Verbinden). */
export const bringLogin = login;

async function session(acc: Account, fresh = false): Promise<Session> {
  const hit = sessions.get(acc.id);
  if (hit && hit.exp > Date.now() && !fresh) return hit;
  const s = await login(acc.email, decrypt(acc.passwordEnc)); // erneut anmelden statt Token erneuern
  sessions.set(acc.id, s);
  return s;
}

async function call(acc: Account, method: string, path: string, body?: unknown): Promise<any> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const s = await session(acc, attempt > 0);
    const r = await fetch(`${BASE()}${path}`, {
      method,
      headers: {
        ...HEAD, Authorization: `Bearer ${s.token}`, "X-BRING-USER-UUID": s.uuid, "X-BRING-PUBLIC-USER-UUID": s.publicUuid,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20_000),
    });
    if (r.status === 401 && attempt === 0) continue;
    if (r.status === 401) throw new BringAuthError("Die Anmeldung bei Bring! ist fehlgeschlagen. Bitte Zugangsdaten prüfen.");
    if (!r.ok) throw httpError(r.status);
    const text = await r.text();
    return text ? JSON.parse(text) : null;
  }
}

export async function loadBringLists(acc: Account): Promise<{ uuid: string; name: string }[]> {
  const s = await session(acc);
  const j = await call(acc, "GET", `/bringusers/${s.uuid}/lists`);
  if (!Array.isArray(j?.lists) || j.lists.some((l: any) => !l?.listUuid)) throw new UserError(UNEXPECTED);
  return (j.lists as any[]).map((l) => ({ uuid: String(l.listUuid), name: String(l.name) }));
}

/** Ein Eintrag ohne Kennung oder Namen heißt: das Format hat sich geändert. Dann lieber abbrechen, als lokal zu löschen. */
function toRemote(i: any): RemoteItem {
  if (!i?.uuid || typeof i.itemId !== "string") throw new UserError(UNEXPECTED);
  return { uuid: String(i.uuid), name: i.itemId, spec: String(i.specification ?? "") };
}

export async function getBringList(acc: Account, listUuid: string): Promise<{ purchase: RemoteItem[]; recently: RemoteItem[] }> {
  const j = await call(acc, "GET", `/v2/bringlists/${encodeURIComponent(listUuid)}`);
  const purchase = j?.items?.purchase, recently = j?.items?.recently;
  if (!Array.isArray(purchase) || !Array.isArray(recently)) throw new UserError(UNEXPECTED);
  return { purchase: purchase.map(toRemote), recently: recently.map(toRemote) };
}

export type Change = { itemId: string; spec: string; uuid: string; operation: "TO_PURCHASE" | "TO_RECENTLY" | "REMOVE" };

export async function pushBringChanges(acc: Account, listUuid: string, changes: Change[]) {
  if (!changes.length) return;
  const base = { accuracy: "0.0", altitude: "0.0", latitude: "0.0", longitude: "0.0" };
  await call(acc, "PUT", `/v2/bringlists/${encodeURIComponent(listUuid)}/items`, { changes: changes.map((c) => ({ ...base, ...c })), sender: "" });
}
