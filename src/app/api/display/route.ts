import { getContext } from "@/lib/auth";
import { reply, readJson } from "@/lib/api-request";
import { endRest, restSince } from "@/lib/display-rest";

export const dynamic = "force-dynamic";

/** Für das angemeldete Wanddisplay: Ist die Ruhe von außen an? Eine Berührung beendet sie. */
export async function GET() {
  if (!(await getContext())) return reply(401, { fehler: "Nicht angemeldet" });
  return reply(200, { since: restSince() });
}

export async function POST(req: Request) {
  const ctx = await getContext();
  if (!ctx?.isDisplay) return reply(403, { fehler: "Nur am Wanddisplay." });
  const json = await readJson(req);
  if ("response" in json) return json.response;
  endRest(Number((json.body as { since?: unknown } | null)?.since));
  return reply(200, { since: restSince() });
}
