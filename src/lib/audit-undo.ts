import crypto from "node:crypto";
import type Database from "better-sqlite3";
import { auditStore } from "./audit-context";
import { metaOf } from "./audit-actions";
import { changesOf, type Change } from "./audit-describe";

type Row = Record<string, unknown>;
export type UndoResult = { ok: true } | { error: string } | { warn: string };
export type Actor = { familyId: number; userId: number | null; source: "phone" | "display" };

// Wer hängt an wem? Nach dem Zurücknehmen darf nichts ins Leere zeigen.
// chores.trip_id fehlt mit Absicht: erledigte „Koffer packen“-Aufgaben bleiben auch ohne ihre Reise bestehen.
const REFS: [child: string, column: string, parent: string][] = [
  ["chore_completions", "chore_id", "chores"], ["chore_completions", "done_by", "users"], ["chore_skips", "chore_id", "chores"], ["chores", "assignee_id", "users"], ["chores", "pet_id", "pets"],
  ["chores", "expedition_id", "expeditions"], ["chores", "category_id", "chore_categories"], ["events", "pet_id", "pets"], ["timetable", "person_id", "users"],
  ["point_ledger", "user_id", "users"], ["redemptions", "user_id", "users"], ["redemptions", "reward_id", "rewards"], ["list_items", "list_id", "lists"],
  ["meal_plan", "recipe_id", "recipes"], ["pet_logs", "pet_id", "pets"], ["pet_logs", "med_id", "pet_meds"], ["pet_health", "pet_id", "pets"],
  ["pet_meds", "pet_id", "pets"], ["pet_weights", "pet_id", "pets"], ["pet_costs", "pet_id", "pets"], ["pet_docs", "pet_id", "pets"],
  ["trip_items", "trip_id", "trips"], ["trip_items", "category_id", "trip_categories"], ["trip_items", "bag_id", "trip_bags"],
  ["trip_travelers", "trip_id", "trips"], ["trip_gear", "category_id", "trip_categories"], ["trip_gear_types", "gear_id", "trip_gear"],
  ["trip_gear_types", "type_id", "trip_types"],
  ["card_members", "card_id", "treasure_cards"], ["card_members", "user_id", "users"], ["card_pauses", "card_id", "treasure_cards"],
  ["card_wins", "card_id", "treasure_cards"], ["card_wins", "redemption_id", "redemptions"],
];

class Stop extends Error {
  constructor(readonly result: { error: string } | { warn: string }) { super("stop"); }
}

/** Nimmt eine Aktivität zurück: alles oder nichts. Selbst wieder eine Aktivität, also erneut umkehrbar. */
export function undo(sqlite: Database.Database, id: number, actor: Actor, force = false): UndoResult {
  const act = sqlite.prepare("select * from audit_activity where id = ? and family_id = ?").get(id, actor.familyId) as
    { id: number; token: string; action: string; detail: string; blocked: string | null; undo_of: number | null; undone_at: number | null } | undefined;
  if (!act) return { error: "Diesen Eintrag gibt es nicht mehr." };
  if (act.undone_at) return { error: "Das wurde schon zurückgenommen." };
  if (act.blocked) return { error: act.blocked };
  const changes = changesOf(sqlite, act.token);
  if (!changes.length) return { error: "Zu diesem Eintrag gibt es nichts zurückzunehmen." };
  const token = crypto.randomBytes(12).toString("hex");
  const state = { token, familyId: actor.familyId, userId: actor.userId, source: actor.source, action: "undo", undoOf: act.id };
  const title = `${metaOf(act.action).label}${act.detail ? `: ${act.detail}` : ""}`;
  try {
    auditStore.run(state, () => sqlite.transaction(() => {
      const touched = apply(sqlite, changes, act.detail);
      checkRefs(sqlite, touched.restored, touched.removed);
      const owed = touched.users.map((u) => ({ u, sum: balance(sqlite, u.id) })).find((x) => x.sum < 0 && x.sum < x.u.before);
      if (owed && !force) {
        const name = (sqlite.prepare("select name from users where id = ?").get(owed.u.id) as Row | undefined)?.name ?? "Die Person";
        throw new Stop({ warn: `${name} hat einen Teil der Schätze schon eingelöst und käme auf ${owed.sum}.` });
      }
      sqlite.prepare("update audit_activity set detail = ? where token = ?").run(act.action === "undo" ? act.detail : title, token);
      sqlite.prepare("update audit_activity set undone_at = ?, undone_by = ? where id = ?").run(Date.now(), actor.userId, act.id);
      if (act.undo_of) sqlite.prepare("update audit_activity set undone_at = null, undone_by = null where id = ?").run(act.undo_of);
    })());
    return { ok: true };
  } catch (e) {
    if (e instanceof Stop) return e.result;
    if (e instanceof Error && /UNIQUE|NOT NULL|constraint/i.test(e.message)) return { error: "Das passt nicht mehr zum heutigen Stand, weil es inzwischen einen gleichen Eintrag gibt." };
    throw e;
  }
}

const balance = (sqlite: Database.Database, userId: number) =>
  (sqlite.prepare("select coalesce(sum(delta), 0) as s from point_ledger where user_id = ?").get(userId) as { s: number }).s;

function apply(sqlite: Database.Database, changes: Change[], detail: string) {
  const restored: { tbl: string; row: Row }[] = [], removed: { tbl: string; row: Row }[] = [];
  const users = new Map<number, { id: number; before: number }>();
  const columns = new Map<string, string[]>();
  const columnsOf = (t: string) => {
    let c = columns.get(t);
    if (!c) columns.set(t, (c = (sqlite.prepare(`pragma table_info("${t.replace(/"/g, "")}")`).all() as { name: string }[]).map((x) => x.name)));
    return c;
  };
  for (const c of [...changes].reverse()) {
    const known = columnsOf(c.tbl);
    if (!known.length || [c.before, c.after].some((r) => r && Object.keys(r).some((k) => !known.includes(k))))
      throw new Stop({ error: "Dieser Eintrag stammt aus einer älteren Version und lässt sich nicht mehr zurücknehmen." });
    const key = JSON.parse(c.rowKey) as Row;
    const where = Object.keys(key).map((k) => `"${k}" = ?`).join(" and ");
    const current = sqlite.prepare(`select * from "${c.tbl}" where ${where}`).get(...Object.values(key)) as Row | undefined;
    const same = (names: string[]) => !!current && names.every((n) => current[n] === c.after![n]);
    const conflict = () => { throw new Stop({ error: laterChange(sqlite, c) }); };

    if (c.tbl === "point_ledger") { // nur anhängen: Gegenbuchung statt Löschen
      if (c.op !== "I") conflict();
      const a = c.after!, userId = a.user_id as number;
      if (!users.has(userId)) users.set(userId, { id: userId, before: balance(sqlite, userId) });
      const old = String(a.reason);
      const reason = old.startsWith("Zurückgenommen: ") ? `Wieder gebucht: ${old.slice(16)}` : `Zurückgenommen: ${detail || old}`;
      sqlite.prepare("insert into point_ledger (user_id, delta, reason, ref_type, ref_id, created_at) values (?, ?, ?, ?, ?, ?)")
        .run(userId, -(a.delta as number), reason, a.ref_type, a.ref_id, Date.now());
      continue;
    }
    if (c.op === "I") {
      if (!same(Object.keys(c.after!))) conflict();
      sqlite.prepare(`delete from "${c.tbl}" where ${where}`).run(...Object.values(key));
      removed.push({ tbl: c.tbl, row: current! });
    } else if (c.op === "U") {
      const diff = Object.keys(c.after!).filter((n) => c.after![n] !== c.before![n]);
      if (!diff.length) continue; // nur ein Geheimfeld geändert: davon gibt es keinen alten Stand
      if (!same(diff)) conflict();
      sqlite.prepare(`update "${c.tbl}" set ${diff.map((n) => `"${n}" = ?`).join(", ")} where ${where}`).run(...diff.map((n) => c.before![n]), ...Object.values(key));
      restored.push({ tbl: c.tbl, row: { ...current, ...c.before } });
    } else {
      if (current) conflict();
      const names = Object.keys(c.before!);
      sqlite.prepare(`insert into "${c.tbl}" (${names.map((n) => `"${n}"`).join(", ")}) values (${names.map(() => "?").join(", ")})`).run(...names.map((n) => c.before![n]));
      restored.push({ tbl: c.tbl, row: c.before! });
    }
  }
  return { restored, removed, users: [...users.values()] };
}

function checkRefs(sqlite: Database.Database, restored: { tbl: string; row: Row }[], removed: { tbl: string; row: Row }[]) {
  for (const { tbl, row } of removed) {
    if (row.id === undefined || sqlite.prepare(`select 1 from "${tbl}" where id = ?`).get(row.id as number)) continue;
    for (const [child, column, parent] of REFS)
      if (parent === tbl && sqlite.prepare(`select 1 from "${child}" where "${column}" = ?`).get(row.id as number))
        throw new Stop({ error: "Daran hängt inzwischen mehr. Bitte zuerst die späteren Aktivitäten zurücknehmen." });
  }
  for (const { tbl, row } of restored)
    for (const [child, column, parent] of REFS)
      if (child === tbl && row[column] != null && !sqlite.prepare(`select 1 from "${parent}" where id = ?`).get(row[column] as number))
        throw new Stop({ error: "Der Eintrag, zu dem das gehört, wurde inzwischen gelöscht. Bitte zuerst dessen Löschung zurücknehmen." });
}

/** Sagt, welche spätere Aktivität im Weg steht. */
function laterChange(sqlite: Database.Database, c: Change): string {
  const later = sqlite.prepare(`select a.action, a.detail from audit_change x join audit_activity a on a.token = x.token
    where x.tbl = ? and x.row_key = ? and x.id > ? order by x.id desc limit 1`).get(c.tbl, c.rowKey, c.id) as { action: string; detail: string } | undefined;
  const what = !later ? null : later.action === "undo" ? "ein Zurücknehmen" : `„${metaOf(later.action).label}${later.detail ? `: ${later.detail}` : ""}“`;
  return what
    ? `Das wurde danach noch geändert (${what}). Bitte zuerst diese Aktivität zurücknehmen.`
    : "Das wurde danach noch geändert, zum Beispiel durch einen automatischen Abgleich.";
}
