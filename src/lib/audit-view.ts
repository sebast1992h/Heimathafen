import { getDb } from "@/db";
import { ACTIONS, AREAS, metaOf, type Area } from "./audit-actions";
import { changesOf, type Change } from "./audit-describe";

export const PAGE = 40;
export type Filter = { familyId: number; who: string; area: string; days: number; minor: boolean; page: number };
export type Entry = {
  id: number; token: string; at: number; who: string; title: string; area: string;
  blocked: string | null; undone: { at: number; by: string | null } | null;
};

const SOURCE = { phone: "", display: "Wanddisplay", api: "Home Assistant" } as const;

export function listHistory(f: Filter): { entries: Entry[]; more: boolean } {
  const where = ["a.family_id = ?"], args: (string | number)[] = [f.familyId];
  const names = (test: (n: string) => boolean) => Object.keys(ACTIONS).filter(test);
  const inList = (list: string[], not = false) => { where.push(`a.action ${not ? "not " : ""}in (${list.map(() => "?").join(",")})`); args.push(...list); };
  if (f.area in AREAS) inList(names((n) => metaOf(n).area === (f.area as Area)));
  if (!f.minor) inList(names((n) => !!metaOf(n).minor), true);
  if (f.who === "display" || f.who === "api") { where.push("a.source = ?"); args.push(f.who); }
  else if (Number(f.who)) { where.push("a.user_id = ?"); args.push(Number(f.who)); }
  if (f.days) { where.push("a.at >= ?"); args.push(Date.now() - f.days * 86_400_000); }
  const rows = getDb().$client.prepare(`
    select a.id, a.token, a.at, a.source, a.action, a.detail, a.blocked, a.undone_at as undoneAt, u.name as who, b.name as undoneBy
    from audit_activity a left join users u on u.id = a.user_id left join users b on b.id = a.undone_by
    where ${where.join(" and ")} order by a.id desc limit ${PAGE + 1} offset ${Math.max(0, f.page - 1) * PAGE}`).all(...args) as
    { id: number; token: string; at: number; source: keyof typeof SOURCE; action: string; detail: string; blocked: string | null; undoneAt: number | null; who: string | null; undoneBy: string | null }[];
  return {
    more: rows.length > PAGE,
    entries: rows.slice(0, PAGE).map((r) => ({
      id: r.id, token: r.token, at: r.at, who: r.who ?? (SOURCE[r.source] || "Unbekannt"),
      title: r.action === "undo" ? `Zurückgenommen: ${r.detail}` : `${metaOf(r.action).label}${r.detail ? `: ${r.detail}` : ""}`,
      area: r.action === "undo" ? "" : AREAS[metaOf(r.action).area], blocked: r.blocked,
      undone: r.undoneAt ? { at: r.undoneAt, by: r.undoneBy } : null,
    })),
  };
}

// ---------- Einzelheiten: vorher und nachher in verständlichen Worten ----------
const TABLES: Record<string, string> = {
  users: "Profil", events: "Termin", chores: "Aufgabe", chore_categories: "Kategorie", chore_completions: "Erledigung", chore_skips: "Ausgelassen", point_ledger: "Schätze", rewards: "Schatz", redemptions: "Anfrage",
  settings: "Einstellung", calendar_sources: "Google-Kalender", lists: "Liste", list_items: "Eintrag", bring_links: "Bring!-Verknüpfung", recipes: "Rezept",
  meal_plan: "Essen", item_categories: "Kategorie", item_symbols: "Symbol", timetable: "Stunde", frame_photos: "Foto", pack_checks: "Schultasche", pets: "Tier", pet_logs: "Pflege",
  pet_health: "Gesundheit", pet_meds: "Medikament", pet_weights: "Gewicht", pet_costs: "Kosten", pet_docs: "Dokument", absences: "Abwesenheit", event_rules: "Terminregel",
  expeditions: "Expedition", trip_types: "Reiseart", trip_categories: "Kategorie", trip_gear: "Vorlage", trip_gear_types: "Zuordnung", trip_bags: "Gepäck",
  trips: "Reise", trip_travelers: "Mitreisende", trip_items: "Packstück", families: "Familie",
  treasure_cards: "Schatzkarte", card_members: "Teilnahme", card_pauses: "Pause", card_wins: "Gewinn",
};
const FIELDS: Record<string, string> = {
  keywords: "Stichwörter", hint: "Tageshinweis", color_key: "Farbe", hide_event: "Termin ausgeblendet", only_persons: "Gilt nur für", partial: "Auch als Wortteil", remind_min: "Erinnerung (Minuten)", remind_who: "Erinnerung an", tasks: "Aufgaben",
  name: "Name", title: "Titel", text: "Text", spec: "Menge", subject: "Fach", item: "Gegenstand", date: "Datum", end_date: "Ende", start_time: "Beginn", end_time: "Ende",
  points: "Schätze", delta: "Schätze", cost: "Preis", reason: "Grund", status: "Stand", active: "Aktiv", checked: "Abgehakt", emoji: "Symbol", role: "Rolle",
  email: "E-Mail", birthday: "Geburtstag", assignee_id: "Wer", user_id: "Person", person_id: "Person", done_by: "Erledigt von", points_user_id: "Schätze an",
  once_date: "Am", days: "Wochentage", repeat_unit: "Einheit", repeat_every: "Abstand", month_rule: "Tag im Monat", repeat_since: "Gilt seit", rotate_ids: "Abwechselnd", category_id: "Kategorie", time_of_day: "Tageszeit", needs_approval: "Freigabe nötig", backlog: "Im Backlog", value: "Wert", key: "Einstellung",
  location: "Ort", note: "Notiz", notes: "Notizen", hidden: "Versteckt", weekday: "Wochentag", room: "Raum", bring: "Mitbringen", grams: "Gramm", cents: "Cent",
  qty: "Anzahl", from_date: "Von", to_date: "Bis", checked_at: "Eingepackt", person_ids: "Personen",
};
const HIDE = new Set(["id", "family_id", "created_at", "sort_order", "source_key", "rule_key"]);
const WORDS: Record<string, string> = {
  pending: "wartet auf Freigabe", approved: "freigegeben", requested: "angefragt", rejected: "abgelehnt",
  morning: "morgens", day: "tagsüber", evening: "abends", admin: "Admin", parent: "Elternteil", child: "Kind",
};
const PERSON = new Set(["assignee_id", "user_id", "person_id", "done_by", "points_user_id", "approved_by", "checked_by", "substitute_id", "owner_user_id", "created_by"]);
const FLAG = new Set(["active", "checked", "needs_approval", "backlog", "hidden", "grouped", "all_day", "in_school", "deleted", "dismissed", "no_school", "leftover", "enabled", "always", "overnight", "per_day", "unused", "by_child", "edited", "rem_approvals", "hide_event", "partial"]);

export type Detail = { head: string; fields: { name: string; before: string | null; after: string | null }[] };

export function details(token: string, people: { id: number; name: string }[]): Detail[] {
  const text = (col: string, v: unknown): string => {
    if (v === null || v === undefined || v === "") return "leer";
    if (PERSON.has(col)) return people.find((p) => p.id === v)?.name ?? "frühere Person";
    if (col === "category_id") return (getDb().$client.prepare("select name from chore_categories where id = ?").get(v) as { name: string } | undefined)?.name ?? "frühere Kategorie";
    if (col === "person_ids" || col === "rotate_ids") return String(v).split(",").map((n) => text("user_id", Number(n))).join(", ");
    if (col === "only_persons") return String(v).split(",").map((n) => text("user_id", Number(n))).join(", ");
    if (col === "remind_who") return v === "event" ? "Person des Termins" : v === "parents" ? "Eltern" : text("user_id", Number(v));
    if (col === "tasks") return (JSON.parse(String(v)) as { title: string }[]).map((t) => t.title).join(", ") || "keine";
    if (FLAG.has(col)) return v ? "ja" : "nein";
    if (col.endsWith("_at") && typeof v === "number") return new Date(v).toLocaleDateString("de-DE");
    return WORDS[String(v)] ?? String(v).slice(0, 200);
  };
  const changes = changesOf(getDb().$client, token);
  const shown = changes.slice(0, 30).map((c: Change) => {
    const keys = Object.keys((c.after ?? c.before)!).filter((k) => !HIDE.has(k) && FIELDS[k]);
    const fields = keys
      .filter((k) => (c.op === "U" ? c.before![k] !== c.after![k] : ![null, ""].includes((c.after ?? c.before)![k] as null)))
      .map((k) => ({ name: FIELDS[k], before: c.op === "I" ? null : text(k, c.before![k]), after: c.op === "D" ? null : text(k, c.after![k]) }));
    return { head: `${TABLES[c.tbl] ?? c.tbl} ${c.op === "I" ? "neu" : c.op === "D" ? "gelöscht" : "geändert"}`, fields };
  });
  return changes.length > shown.length ? [...shown, { head: `und ${changes.length - shown.length} weitere Änderungen`, fields: [] }] : shown;
}
