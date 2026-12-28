import { and, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { getDb } from "@/db";
import { googleAccounts } from "@/db/schema";
import { note } from "@/lib/audit";
import { getContext } from "@/lib/auth";
import { CAL_SCOPE, emailFromIdToken, exchangeCode, refreshCalendarList } from "@/lib/google";
import { encrypt } from "@/lib/secret";
import { explain } from "@/lib/errors";

export const dynamic = "force-dynamic";
const go = (q: string) => new Response(null, { status: 302, headers: { Location: `/verwaltung?tab=verbindungen&${q}#google` } });
const fail = (msg: string) => go(`google_error=${encodeURIComponent(msg)}`);

export async function GET(req: NextRequest) {
  const ctx = await getContext();
  if (!ctx || !ctx.canEdit) return fail("Bitte erst anmelden und mit der PIN entsperren, dann noch einmal verbinden.");
  const jar = await cookies();
  const expected = jar.get("hh_gstate")?.value;
  jar.delete("hh_gstate");
  const p = req.nextUrl.searchParams;
  if (p.get("error")) return fail(p.get("error") === "access_denied" ? "Der Zugriff wurde in Google abgelehnt." : `Google hat die Anmeldung abgebrochen (${p.get("error")}). Bitte noch einmal versuchen.`);
  if (!expected || p.get("state") !== expected || !p.get("code")) return fail("Die Anmeldung bei Google ist abgelaufen. Bitte noch einmal versuchen.");
  try {
    const t = await exchangeCode(p.get("code")!);
    if (!(t.scope ?? "").includes(CAL_SCOPE)) return fail("Der Kalender-Zugriff wurde nicht erlaubt. Bitte beim Verbinden alle Häkchen gesetzt lassen.");
    if (!t.refresh_token)
      return fail("Google hat keinen Dauer-Zugriff erteilt. Entferne Heimathafen unter myaccount.google.com/permissions und verbinde noch einmal.");
    const email = emailFromIdToken(t.id_token);
    if (!email) return fail("Die E-Mail-Adresse des Google-Kontos konnte nicht gelesen werden.");
    const db = getDb();
    const existing = db.select().from(googleAccounts).where(and(eq(googleAccounts.familyId, ctx.family.id), eq(googleAccounts.email, email))).get();
    let id: number;
    if (existing) {
      db.update(googleAccounts).set({ refreshTokenEnc: encrypt(t.refresh_token), scope: t.scope ?? null, status: "ok", lastError: null }).where(eq(googleAccounts.id, existing.id)).run();
      id = existing.id;
    } else {
      id = db.insert(googleAccounts).values({ familyId: ctx.family.id, ownerUserId: ctx.user.id, email, refreshTokenEnc: encrypt(t.refresh_token), scope: t.scope ?? null }).returning().get().id;
    }
    await note("connectGoogle", ctx.family.id, ctx.user.id);
    try {
      await refreshCalendarList(id);
    } catch (e) {
      return fail(`Verbunden, aber die Kalenderliste konnte nicht geladen werden. ${explain(e, "Google")}`);
    }
    return go("google=ok");
  } catch (e) {
    return fail(explain(e, "Google"));
  }
}
