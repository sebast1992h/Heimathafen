import type Database from "better-sqlite3";
import { auditStore } from "../lib/audit-context";

/**
 * Temporäre Trigger zeichnen jede Zeilenänderung auf, die während einer Handlung passiert.
 * Sie gelten nur für diese Verbindung; andere Programme können die Datenbank weiter ganz normal öffnen.
 */

// Nicht aufgezeichnet: Geheimnisse, Sitzungen, Zwischenspeicher und was die App selbst erzeugt.
export const UNTRACKED = new Set([
  "sessions", "push_subscriptions", "notifications", "google_accounts", "bring_accounts", "ext_events",
  "school_holidays", "notes", "note_reads", "audit_activity", "audit_change",
  "care_areas", "care_views", "care_people", "care_moments", "care_reviews", // „Alle Hände an Deck“ geht nur die Eltern etwas an, und Einschätzungen bleiben verdeckt
]);
// Spalten, die nie in den Verlauf kommen.
export const SECRET_COLUMNS: Record<string, string[]> = { users: ["password_hash", "pin_hash"] };
// Nur diese Einstellungen werden aufgezeichnet; alle anderen können Zugangsdaten enthalten.
export const TRACKED_SETTINGS = [
  "week_mode", "week_back", "holiday_state", "show_holidays", "show_school_holidays", "calendar_write_target",
  "morning_on", "morning_start", "morning_end", "morning_weekend", "evening_on", "evening_start", "evening_end", "evening_weekend", "weather_place", "weather_lat", "weather_lon",
  "frame_on", "frame_idle", "frame_seconds", "frame_source", "frame_folder", "sleep_on", "sleep_start", "sleep_end", "sleep_mode",
  "notes_on", "notes_days", "notes_phrases", "backup_on", "backup_at", "backup_keep", "audit_keep_days",
];

type Col = { name: string; pk: number };

export function installAuditTriggers(sqlite: Database.Database) {
  sqlite.function("hh_audit", (key: unknown) => {
    const s = auditStore.getStore();
    if (!s) return null;
    return key === "token" ? s.token : key === "family" ? s.familyId : key === "user" ? s.userId
      : key === "source" ? s.source : key === "action" ? s.action : key === "undoOf" ? s.undoOf : null;
  });
  const tables = sqlite.prepare("select name from sqlite_master where type = 'table' and name not like 'sqlite_%' and name not like '\\_\\_%' escape '\\'").all() as { name: string }[];
  for (const { name: t } of tables) {
    if (UNTRACKED.has(t)) continue;
    const cols = sqlite.prepare(`pragma table_info("${t}")`).all() as Col[];
    const keys = cols.filter((c) => c.pk).sort((a, b) => a.pk - b.pk).map((c) => c.name);
    if (!keys.length) continue;
    const data = cols.map((c) => c.name).filter((n) => !SECRET_COLUMNS[t]?.includes(n));
    const json = (row: "OLD" | "NEW", names: string[]) => `json_object(${names.map((n) => `'${n}', ${row}."${n}"`).join(", ")})`;
    const only = (row: "OLD" | "NEW") => (t === "settings" ? ` and ${row}."key" in (${TRACKED_SETTINGS.map((k) => `'${k}'`).join(", ")})` : "");
    const changed = cols.map((c) => `OLD."${c.name}" is not NEW."${c.name}"`).join(" or ");
    for (const [op, event, row, when] of [
      ["I", "insert", "NEW", only("NEW")],
      ["U", "update", "NEW", `${only("NEW")} and (${changed})`],
      ["D", "delete", "OLD", only("OLD")],
    ] as const) {
      sqlite.exec(`
        create temp trigger if not exists "audit_${op}_${t}" after ${event} on main."${t}"
        when hh_audit('token') is not null${when}
        begin
          -- kein „or ignore“: bei einem Upsert außen würde SQLite das im Trigger überstimmen
          insert into audit_activity (token, family_id, at, user_id, source, action, detail, undo_of)
            select hh_audit('token'), hh_audit('family'), cast(unixepoch('subsec') * 1000 as integer), hh_audit('user'), hh_audit('source'), hh_audit('action'), '', hh_audit('undoOf')
            where not exists (select 1 from audit_activity where token = hh_audit('token'));
          insert into audit_change (token, tbl, row_key, op, before, after)
            values (hh_audit('token'), '${t}', ${json(row, keys)}, '${op}', ${op === "I" ? "null" : json("OLD", data)}, ${op === "D" ? "null" : json("NEW", data)});
        end`);
    }
  }
}
