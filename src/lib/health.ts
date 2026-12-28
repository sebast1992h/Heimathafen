import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { bringAccounts, bringLinks, calendarSources, googleAccounts } from "@/db/schema";
import { getBackupSettings } from "./backup";
import { getCredentials } from "./google";
import { mealieConfig } from "./mealie";
import { pushKeyReadable } from "./push";
import { getSetting } from "./settings";

export type Problem = { key: string; name: string; text: string; tab: "verbindungen" | "sicherung" | "geraet" };

// Ein einzelner Aussetzer ist kein Grund für einen Hinweis: erst wenn so lange nichts mehr ankam
const STALE = 2 * 3_600_000;
const stale = (lastError: string | null, lastOk: number | null) => !!lastError && Date.now() - (lastOk ?? 0) > STALE;

/** Verbindungen, die gerade oder seit längerem nicht funktionieren. Für den Hinweis an die Eltern. */
export function getProblems(familyId: number): Problem[] {
  const db = getDb();
  const out: Problem[] = [];
  const add = (key: string, name: string, text: string, tab: Problem["tab"] = "verbindungen") => out.push({ key, name, text, tab });

  const google = db.select().from(googleAccounts).where(eq(googleAccounts.familyId, familyId)).all();
  if (google.length && !getCredentials()) add("google", "Google-Kalender", "Die Zugangsdaten lassen sich nicht lesen. Bitte neu eintragen.");
  else for (const a of google) {
    const broken = db.select().from(calendarSources).where(eq(calendarSources.accountId, a.id)).all().find((s) => s.enabled && stale(s.lastError, s.lastSyncedAt));
    if (a.status === "reconnect") add("google", "Google-Kalender", a.lastError ?? "Bitte neu verbinden.");
    else if (broken) add("google", "Google-Kalender", `${broken.name}: ${broken.lastError}`);
    else continue;
    break;
  }

  for (const a of db.select().from(bringAccounts).where(eq(bringAccounts.familyId, familyId)).all()) {
    const broken = db.select().from(bringLinks).where(eq(bringLinks.accountId, a.id)).all().find((l) => stale(l.lastError, l.lastSyncedAt));
    if (a.status === "error") add("bring", "Bring!", a.lastError ?? "Die Anmeldung ist fehlgeschlagen.");
    else if (broken) add("bring", "Bring!", broken.lastError!);
  }

  if (getSetting("mealie_url") && getSetting("mealie_token") && !mealieConfig())
    add("mealie", "Mealie", "Der gespeicherte Token lässt sich nicht lesen. Bitte Mealie neu verbinden.");

  const backup = getBackupSettings();
  if (backup.enabled && backup.lastOk === false) add("backup", "Datensicherung", backup.lastMsg, "sicherung");

  if (getSetting("vapid_private") && !pushKeyReadable())
    add("push", "Benachrichtigungen", "Bitte auf jedem Gerät einmal neu aktivieren (der Schlüssel ist nicht mehr lesbar).", "geraet");

  return out;
}
