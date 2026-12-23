// Prüfen der Anfrage, mit der Home Assistant & Co. eine Aufgabe anlegen. Ohne Datenbank, damit testbar.
export type ApiTask = { title: string; person: string | null; emoji: string | null; points: number; timeOfDay: "morning" | "day" | "evening"; needsApproval: boolean };

const TIMES = { morgens: "morning", tagsueber: "day", "tagsüber": "day", abends: "evening" } as const;
const FIELDS = ["titel", "person", "emoji", "schaetze", "tageszeit", "freigabe"];

export function parseApiTask(body: unknown): { task: ApiTask } | { error: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { error: "Erwartet wird ein JSON-Objekt." };
  const o = body as Record<string, unknown>;
  const unknown = Object.keys(o).filter((k) => !FIELDS.includes(k));
  if (unknown.length) return { error: `Unbekanntes Feld: ${unknown.join(", ")}. Erlaubt: ${FIELDS.join(", ")}.` };
  // Vorlagen in Home Assistant liefern auch bei Zahlen und Wahrheitswerten oft Text; leer heißt „nicht angegeben“.
  const text = (k: string) => (o[k] === undefined || o[k] === null ? "" : String(o[k]).trim());

  const title = typeof o.titel === "string" ? o.titel.trim().replace(/\s+/g, " ") : "";
  if (!title) return { error: "Das Feld „titel“ fehlt." };
  if (title.length > 100) return { error: "Der Titel darf höchstens 100 Zeichen haben." };

  const points = text("schaetze") === "" ? 1 : Number(text("schaetze"));
  if (!Number.isInteger(points) || points < 0 || points > 100) return { error: "„schaetze“ muss eine ganze Zahl von 0 bis 100 sein." };

  const time = text("tageszeit").toLowerCase() || "tagsueber";
  if (!(time in TIMES)) return { error: "„tageszeit“ muss morgens, tagsueber oder abends sein." };

  const approval = text("freigabe").toLowerCase() || "true";
  if (approval !== "true" && approval !== "false") return { error: "„freigabe“ muss true oder false sein." };

  const emoji = text("emoji");
  if (emoji.length > 16) return { error: "„emoji“ soll ein einzelnes Symbol sein." };

  return { task: { title, person: text("person") || null, emoji: emoji || null, points, timeOfDay: TIMES[time as keyof typeof TIMES], needsApproval: approval === "true" } };
}
