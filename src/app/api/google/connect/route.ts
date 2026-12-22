import crypto from "node:crypto";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { cookieOpts, getContext } from "@/lib/auth";
import { authUrl, baseUrl, getCredentials } from "@/lib/google";

export const dynamic = "force-dynamic";
const back = (msg: string) => new Response(null, { status: 302, headers: { Location: `/verwaltung?tab=verbindungen&google_error=${encodeURIComponent(msg)}#google` } });

export async function GET(req: NextRequest) {
  const ctx = await getContext();
  if (!ctx) return new Response(null, { status: 302, headers: { Location: "/login" } });
  if (!ctx.canEdit) return back("Bitte erst mit der PIN entsperren.");
  if (!getCredentials()) return back("Bitte zuerst die Google-Zugangsdaten eintragen.");
  const expected = new URL(baseUrl()).host;
  if (req.headers.get("host") !== expected)
    return back(`Zum Verbinden bitte Heimathafen unter ${baseUrl()} öffnen. Google erlaubt als Rücksprung-Adresse nur localhost oder HTTPS.`);
  const state = crypto.randomBytes(24).toString("base64url");
  (await cookies()).set("hh_gstate", state, cookieOpts(600));
  return new Response(null, { status: 302, headers: { Location: authUrl(state, ctx.user.email) } });
}
