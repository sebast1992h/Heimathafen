import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { families } from "@/db/schema";
import { familyForToken, tokenCanRead } from "@/lib/api-token";
import { dayOverview } from "@/lib/overview";

export const dynamic = "force-dynamic";

const reply = (status: number, body: object) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

/** Tagesüberblick zum Lesen (Aufgaben, Termine, Schule, Essen, Tiere, Reise). Anmeldung nur per Zugangsschlüssel. */
export async function GET(req: Request) {
  const familyId = familyForToken(req.headers.get("authorization"));
  if (familyId === null) return reply(401, { fehler: "Zugangsschlüssel fehlt oder ist ungültig." });
  if (!tokenCanRead()) return reply(403, { fehler: "Dieser Schlüssel darf nur Aufgaben anlegen. Erzeuge unter Verwaltung → Verbindungen einen neuen." });
  const family = getDb().select().from(families).where(eq(families.id, familyId)).get();
  if (!family) return reply(401, { fehler: "Zugangsschlüssel ist ungültig." });
  return reply(200, dayOverview(family));
}
