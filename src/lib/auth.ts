import crypto from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { appSecret } from "./secret";
import { nowIn } from "./dates";
import { rollOverChores } from "./overdue";
import { families, sessions, users, type Family, type User } from "@/db/schema";

const DAY_MS = 86_400_000;
const sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

// ---------- Passwörter und PINs (scrypt, Bordmittel von Node) ----------
export function hashSecret(secret: string): string {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(secret, salt, 64);
  return `s1$${salt.toString("hex")}$${hash.toString("hex")}`;
}
export function verifySecret(secret: string, stored: string | null): boolean {
  if (!stored) return false;
  const [v, salt, hash] = stored.split("$");
  if (v !== "s1" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = crypto.scryptSync(secret, Buffer.from(salt, "hex"), expected.length);
  return crypto.timingSafeEqual(actual, expected);
}

const hmac = (s: string) => crypto.createHmac("sha256", appSecret()).update(s).digest("hex");

// ---------- Cookies ----------
const secure = (process.env.BASE_URL ?? "").startsWith("https://");
export const cookieOpts = (maxAgeSec: number) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure,
  path: "/",
  maxAge: maxAgeSec,
});

// ---------- Anmelde-Versuche begrenzen ----------
const attempts = new Map<string, { n: number; until: number }>();
export const allowAttempt = (key: string) => {
  const a = attempts.get(key);
  return !(a && a.until > Date.now() && a.n >= 5);
};
export const failAttempt = (key: string) => {
  const a = attempts.get(key);
  const now = Date.now();
  if (!a || a.until < now) attempts.set(key, { n: 1, until: now + 10 * 60_000 });
  else a.n++;
};
export const clearAttempts = (key: string) => attempts.delete(key);

// ---------- Sitzungen ----------
export async function createSession(userId: number, isDisplay: boolean) {
  const token = crypto.randomBytes(32).toString("base64url");
  const days = isDisplay ? 365 : 30;
  getDb()
    .insert(sessions)
    .values({ id: sha(token), userId, isDisplay, expiresAt: Date.now() + days * DAY_MS })
    .run();
  (await cookies()).set("hh_session", token, cookieOpts(days * 86_400));
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get("hh_session")?.value;
  if (token) getDb().delete(sessions).where(eq(sessions.id, sha(token))).run();
  for (const k of ["hh_session", "hh_unlock", "hh_filter"]) jar.delete(k);
}

// ---------- Entsperren (Bearbeitungsschutz am Display) ----------
export const UNLOCK_SECONDS = 120;
export async function setUnlock(sessionId: string) {
  const exp = Date.now() + UNLOCK_SECONDS * 1000;
  (await cookies()).set("hh_unlock", `${exp}.${hmac(`${sessionId}:${exp}`)}`, cookieOpts(UNLOCK_SECONDS));
}
function verifyUnlock(sessionId: string, value?: string): boolean {
  if (!value) return false;
  const [exp, sig] = value.split(".");
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  const expected = hmac(`${sessionId}:${exp}`);
  return sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
}

// ---------- Kontext einer Anfrage ----------
export type Ctx = {
  user: User;
  family: Family;
  people: User[];
  filterId: number | null;
  sessionId: string;
  isDisplay: boolean;
  canEdit: boolean;
  tz: string;
};

export const getContext = cache(async (): Promise<Ctx | null> => {
  const jar = await cookies();
  const token = jar.get("hh_session")?.value;
  if (!token) return null;
  const db = getDb();
  const sessionId = sha(token);
  const session = db.select().from(sessions).where(eq(sessions.id, sessionId)).get();
  if (!session || session.expiresAt < Date.now()) return null;
  const user = db.select().from(users).where(and(eq(users.id, session.userId), eq(users.active, true))).get();
  if (!user) return null;
  const family = db.select().from(families).where(eq(families.id, user.familyId)).get();
  if (!family) return null;
  rollOverChores(family.id, nowIn(family.timezone).date); // vor jeder Seite, damit „heute“ Liegengebliebenes enthält
  const people = db
    .select()
    .from(users)
    .where(and(eq(users.familyId, family.id), eq(users.active, true)))
    .orderBy(asc(users.id))
    .all();
  const f = Number(jar.get("hh_filter")?.value);
  const unlocked = verifyUnlock(sessionId, jar.get("hh_unlock")?.value);
  return {
    user,
    family,
    people,
    filterId: people.some((p) => p.id === f) ? f : null,
    sessionId,
    isDisplay: session.isDisplay,
    canEdit: user.role !== "child" && (!session.isDisplay || unlocked),
    tz: family.timezone,
  };
});

export const hasFamily = () => !!getDb().select().from(families).get();

export async function requireCtx(): Promise<Ctx> {
  const ctx = await getContext();
  if (ctx) return ctx;
  redirect(hasFamily() ? "/login" : "/setup");
}
