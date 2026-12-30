import type Database from "better-sqlite3";

export type Change = { id: number; tbl: string; rowKey: string; op: "I" | "U" | "D"; before: Record<string, unknown> | null; after: Record<string, unknown> | null };

export function changesOf(sqlite: Database.Database, token: string): Change[] {
  const rows = sqlite.prepare("select id, tbl, row_key as rowKey, op, before, after from audit_change where token = ? order by id").all(token) as (Omit<Change, "before" | "after"> & { before: string | null; after: string | null })[];
  return rows.map((r) => ({ ...r, before: r.before ? JSON.parse(r.before) : null, after: r.after ? JSON.parse(r.after) : null }));
}

// Welche der Änderungen benennt die Handlung am besten?
const MAIN = ["event_rules", "chore_completions", "chore_skips", "redemptions", "users", "pets", "trips", "trip_gear", "expeditions", "lists", "rewards", "treasure_cards", "chores", "events", "timetable", "meal_plan", "recipes", "list_items", "trip_items"];
const rank = (t: string) => { const i = MAIN.indexOf(t); return i < 0 ? MAIN.length : i; };

/** Kurzer Gegenstand der Handlung, z. B. der Titel der Aufgabe. */
export function describe(sqlite: Database.Database, changes: Change[]): string {
  if (!changes.length) return "";
  const best = Math.min(...changes.map((c) => rank(c.tbl)));
  const main = changes.filter((c) => rank(c.tbl) === best);
  const row = (main[0].after ?? main[0].before) as Record<string, unknown> | null;
  if (!row) return "";
  const get = (table: string, col: string, id: unknown) =>
    (sqlite.prepare(`select "${col}" as v from "${table}" where id = ?`).get(id as number) as { v: string } | undefined)?.v;
  let text = String(row.title ?? row.name ?? row.text ?? row.subject ?? row.item ?? "");
  let who: string | undefined;
  if (main[0].tbl === "chore_completions") { text = get("chores", "title", row.chore_id) ?? ""; who = get("users", "name", row.points_user_id ?? row.done_by); }
  else if (main[0].tbl === "chore_skips") text = get("chores", "title", row.chore_id) ?? "";
  else if (main[0].tbl === "redemptions") { text = get("rewards", "title", row.reward_id) ?? ""; who = get("users", "name", row.user_id); }
  else if (!text && row.card_id) text = get("treasure_cards", "title", row.card_id) ?? "";
  else if (!text && row.pet_id) text = get("pets", "name", row.pet_id) ?? "";
  else if (!text && row.user_id) text = get("users", "name", row.user_id) ?? "";
  else if (!text && row.gear_id) text = get("trip_gear", "name", row.gear_id) ?? "";
  const more = new Set(main.map((c) => c.rowKey)).size - 1;
  return [text, who ? `(${who})` : "", more > 0 ? `und ${more} weitere` : ""].filter(Boolean).join(" ").slice(0, 120);
}

/** Gründe, die erst an den geänderten Zeilen zu sehen sind. */
export function blockedBy(sqlite: Database.Database, changes: Change[]): string | null {
  const linked = (listId: unknown) => !!sqlite.prepare("select 1 from bring_links where list_id = ?").get(listId as number);
  // Nur ein Geheimfeld geändert: davon ist absichtlich kein alter Stand gespeichert
  if (changes.every((c) => c.op === "U" && JSON.stringify(c.before) === JSON.stringify(c.after)))
    return "Passwort und PIN werden nicht aufgezeichnet und lassen sich nicht zurücksetzen.";
  for (const c of changes) {
    const rows = [c.before, c.after].filter(Boolean) as Record<string, unknown>[];
    if (c.tbl === "bring_links") return "Die Verknüpfung mit Bring! lässt sich so nicht wiederherstellen.";
    if (c.tbl === "list_items" && rows.some((r) => r.bring_uuid || linked(r.list_id))) return "Die Liste ist mit Bring! verbunden.";
  }
  return null;
}
