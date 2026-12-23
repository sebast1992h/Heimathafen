export const reply = (status: number, body: object) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

/** JSON-Körper einer Anfrage lesen, mit Größengrenze. */
export async function readJson(req: Request): Promise<{ body: unknown } | { response: Response }> {
  const raw = await req.text();
  if (raw.length > 4000) return { response: reply(413, { fehler: "Die Anfrage ist zu groß." }) };
  try { return { body: JSON.parse(raw) }; } catch { return { response: reply(400, { fehler: "Die Anfrage ist kein gültiges JSON." }) }; }
}
