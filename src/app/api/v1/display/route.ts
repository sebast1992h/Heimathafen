import { readJson, reply } from "@/lib/api-request";
import { familyForToken, tokenCanDisplay } from "@/lib/api-token";
import { restState, setRest } from "@/lib/display-rest";

export const dynamic = "force-dynamic";

/** Ruhemodus des Wanddisplays lesen und schalten. Anmeldung nur per Zugangsschlüssel. */
function denied(req: Request): Response | null {
  if (familyForToken(req.headers.get("authorization")) === null) return reply(401, { fehler: "Zugangsschlüssel fehlt oder ist ungültig." });
  if (!tokenCanDisplay()) return reply(403, { fehler: "Dieser Schlüssel darf das Display nicht steuern. Bitte einen neuen erzeugen." });
  return null;
}

export async function GET(req: Request) {
  return denied(req) ?? reply(200, restState());
}

export async function POST(req: Request) {
  const no = denied(req);
  if (no) return no;
  const json = await readJson(req);
  if ("response" in json) return json.response;
  const raw = (json.body as { ruhe?: unknown } | null)?.ruhe;
  const value = typeof raw === "string" ? raw.toLowerCase() : raw;
  if (value !== true && value !== false && value !== "true" && value !== "false") return reply(400, { fehler: "Erwartet wird {\"ruhe\": true} oder {\"ruhe\": false}." });
  setRest(value === true || value === "true");
  return reply(200, restState());
}
