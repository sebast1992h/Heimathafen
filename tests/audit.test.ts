import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";

const DATA = fs.mkdtempSync(path.join(os.tmpdir(), "hh-audit-"));
process.env.DATA_DIR = DATA;

let ctx: Record<string, unknown>;
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirect"); } }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
vi.mock("@/lib/auth", async (orig) => ({ ...(await orig<object>()), getContext: async () => ctx }));

type Db = import("better-sqlite3").Database;
let sql: Db;
let A: typeof import("@/app/actions"), P: typeof import("@/app/pet-actions"), T: typeof import("@/app/trip-actions");
let G: typeof import("@/app/trip-gear-actions"), M: typeof import("@/app/meal-actions"), U: typeof import("@/app/audit-actions");

const fd = (o: Record<string, string | string[]>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) for (const x of [v].flat()) f.append(k, x);
  return f;
};
const all = (q: string, ...a: unknown[]) => sql.prepare(q).all(...a) as Record<string, unknown>[];
const one = (q: string, ...a: unknown[]) => sql.prepare(q).get(...a) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const last = () => one("select * from audit_activity order by id desc limit 1");
const count = () => one("select count(*) n from audit_activity").n as number;
const balance = (id: number) => one("select coalesce(sum(delta),0) s from point_ledger where user_id = ?", id).s as number;
/** Alle aufgezeichneten Tabellen; das Schätze-Buch zählt nur als Summe, gesendete Meldungen bleiben gesendet. */
function dump() {
  const tables = all("select name from sqlite_master where type='table' and name not like 'sqlite_%' and name not like '\\_\\_%' escape '\\' and name not like 'audit%' and name not in ('point_ledger','notifications') order by name");
  return JSON.stringify([tables.map((t) => [t.name, all(`select * from "${t.name}" order by 1, 2`)]), all("select user_id, sum(delta) s from point_ledger group by user_id having s != 0")]);
}
const today = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(new Date());

/** Handlung ausführen, zurücknehmen, mit dem Stand davor vergleichen; danach das Zurücknehmen selbst zurücknehmen. */
async function roundtrip(action: () => Promise<unknown>) {
  const before = dump(), n = count();
  const r = await action();
  expect(r).not.toHaveProperty("error");
  expect(count()).toBe(n + 1);
  const id = last().id as number, after = dump();
  expect(after).not.toBe(before);
  expect(await U.undoActivity(id)).toEqual({ ok: true });
  expect(dump()).toBe(before);
  expect(await U.undoActivity(id)).toHaveProperty("error"); // nicht zweimal
  expect(await U.undoActivity(last().id as number)).toEqual({ ok: true }); // Zurücknehmen zurücknehmen
  expect(dump()).toBe(after);
  expect(one("select undone_at from audit_activity where id = ?", id).undone_at).toBeNull();
}

beforeAll(async () => {
  const { getDb } = await import("@/db");
  sql = getDb().$client;
  [A, P, T, G, M, U] = await Promise.all([import("@/app/actions"), import("@/app/pet-actions"), import("@/app/trip-actions"), import("@/app/trip-gear-actions"), import("@/app/meal-actions"), import("@/app/audit-actions")]);
  sql.prepare("insert into families (id,name,created_at) values (1,'Test',1)").run();
  const user = sql.prepare("insert into users (id,family_id,name,role,color_key,email,password_hash,active,created_at) values (?,1,?,?,?,?,?,1,1)");
  user.run(1, "Papa", "admin", "teal", "papa@test.de", "GEHEIMHASH");
  user.run(2, "Mia", "child", "pink", "mia@test.de", "GEHEIMHASH2");
  sql.prepare("insert into lists (id,family_id,title,created_at) values (1,1,'Einkauf',1)").run();
  const people = () => all("select id,name,role,active,color_key as colorKey from users where active = 1");
  ctx = { get people() { return people(); }, user: { id: 1, role: "admin" }, family: { id: 1, name: "Test", timezone: "Europe/Berlin" }, filterId: null, sessionId: "x", isDisplay: false, canEdit: true, tz: "Europe/Berlin" };
});

describe("Verlauf", () => {
  it("legt je Person und Tageszeit eine Aufgabe an, in einem Schritt zurücknehmbar", async () => {
    const titled = (t: string) => all("select assignee_id a, time_of_day t, remind_time r from chores where title = ? order by id", t);
    await roundtrip(() => A.saveChore(fd({ title: "Putzen", assigneeId: ["1", "2"], timeOfDay: ["evening", "morning"], remindTime_morning: "07:00", remindTime_evening: "19:00" })));
    expect(titled("Putzen")).toEqual([
      { a: 1, t: "morning", r: "07:00" }, { a: 1, t: "evening", r: "19:00" }, { a: 2, t: "morning", r: "07:00" }, { a: 2, t: "evening", r: "19:00" },
    ]);
    // „Allgemein“ kommt nie zusätzlich zu Personen; ohne Personen eine Aufgabe ohne Erinnerung
    await A.saveChore(fd({ title: "Gemischt", assigneeId: ["", "2"], timeOfDay: "day", remindTime: "12:00" }));
    await A.saveChore(fd({ title: "Alle", assigneeId: "", timeOfDay: ["morning", "day"], remindTime_day: "12:00" }));
    expect(titled("Gemischt")).toEqual([{ a: 2, t: "day", r: "12:00" }]);
    expect(titled("Alle")).toEqual([{ a: null, t: "morning", r: null }, { a: null, t: "day", r: null }]);
    sql.prepare("delete from chores where title in ('Putzen','Gemischt','Alle')").run();
  });
  it("nimmt Aufgaben, Schätze und Listen zurück", async () => {
    await roundtrip(() => A.saveChore(fd({ title: "Zimmer", assigneeId: "2", points: "3", needsApproval: "on" })));
    const chore = one("select id from chores where title='Zimmer'").id as number;
    await roundtrip(() => A.toggleChore(chore, today()));
    expect(balance(2)).toBe(3);
    await roundtrip(() => A.toggleChore(chore, today())); // wieder öffnen
    await A.toggleChore(chore, today());
    await roundtrip(() => A.deleteChore(chore));
    await roundtrip(() => A.addListItem(1, fd({ text: "Milch" })));
    const item = one("select id from list_items where text='Milch'").id as number;
    await roundtrip(() => A.toggleListItem(item));
    await roundtrip(() => A.deleteListItem(item));
    await roundtrip(() => A.saveList(fd({ title: "Geschenke", hidden: "on" })));
    await roundtrip(() => A.saveLesson(fd({ personId: "2", subject: "Sport", startTime: "08:00", endTime: "09:00", day: ["1", "2"] })));
    await roundtrip(() => A.saveEvent(fd({ title: "Zahnarzt", date: today(), startTime: "10:00", endTime: "11:00" })));
    await roundtrip(() => A.saveViewSettings(fd({ state: "SH", weekMode: "rolling", weekBack: "2", showHolidays: "on" })));
    await roundtrip(() => M.saveMeal({ date: today(), slot: "dinner", recipeId: null, leftover: true, addToList: false, listId: null, indexes: [] }));
  });

  it("nimmt Tiere, Reisen, Vorlagen und Profile zurück", async () => {
    await roundtrip(() => P.savePet(fd({ name: "Balu", species: "dog" })));
    const pet = one("select id from pets where name='Balu'").id as number;
    const dogTemplates = (await import("@/lib/pet-core")).speciesOf("dog").templates.map((t) => t.key);
    await roundtrip(() => P.addPetTemplates(fd({ petId: String(pet), tpl: dogTemplates, points: "1" })));
    await roundtrip(() => P.addWeight(fd({ petId: String(pet), kg: "20" })));
    await roundtrip(() => P.addPetDoc((() => { const f = fd({ petId: String(pet), title: "Impfpass" }); f.append("file", new File([Buffer.from("%PDF-1.4 test test")], "a.pdf")); return f; })()));
    const file = one("select file from pet_docs").file as string;
    await roundtrip(() => P.deletePet(pet));
    expect(fs.existsSync(path.join(DATA, "trash", "pet-docs", file))).toBe(true);
    expect(await U.undoActivity(one("select id from audit_activity where action='deletePet' order by id desc").id as number)).toEqual({ ok: true });
    expect(fs.existsSync(path.join(DATA, "pet-docs", file))).toBe(true); // Datei ist wieder da

    await roundtrip(() => G.startTemplates(true));
    const type = one("select id from trip_types order by id limit 1").id as number;
    await roundtrip(() => T.saveTrip(fd({ title: "Ostsee", from: "2031-05-01", to: "2031-05-05", userId: ["1", "2"], typeId: String(type), taskUser: "2" })));
    const trip = one("select id from trips").id as number;
    await roundtrip(() => T.saveTrip(fd({ id: String(trip), title: "Nordsee", from: "2031-05-01", to: "2031-05-09", userId: ["1"], typeId: String(type) })));
    await roundtrip(() => T.deleteTrip(trip));
    await roundtrip(() => G.deleteTripMeta("type", type));
    await roundtrip(() => A.saveUser(fd({ name: "Tom", colorKey: "teal", role: "child" })));
    await roundtrip(() => A.deleteUser(2));
  });

  it("verträgt mehrere Einstellungen in einer Handlung", async () => {
    const save = (start: string, end: string) => A.saveMorningSettings(fd({ on: "on", start, end }));
    await roundtrip(() => save("06:00", "09:00"));
    await roundtrip(() => save("07:00", "10:00")); // zwei vorhandene Einstellungen ändern
  });

  it("nimmt Schatzkarten samt Gewinn, Gutschein und Bonus zurück", async () => {
    const C = await import("@/app/card-actions");
    await A.saveReward(fd({ title: "Eis", cost: "5", emoji: "🍦" }));
    const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(new Date());
    const yesterday = new Date(Date.parse(today) - 86_400_000).toISOString().slice(0, 10);
    await A.saveChore(fd({ title: "Zähne", assigneeId: "1", points: "0", timeOfDay: "morning", repeat: "daily" }));
    const chore = one("select id from chores order by id desc limit 1").id as number;
    const reward = one("select id from rewards order by id desc limit 1").id as number;
    sql.prepare("update chores set starts_on = ? where id = ?").run(yesterday, chore);
    await roundtrip(() => C.saveCard(fd({ title: "Karte", days: "2", startsOn: yesterday, bonus: "7", rewardId: String(reward), p_1: "on", c_1: String(chore) })));
    const card = one("select id from treasure_cards").id as number;
    await roundtrip(() => C.pauseCard(card, true));
    await roundtrip(() => C.pauseCard(card, false));
    await A.toggleChore(chore, yesterday);
    expect(all("select * from card_wins")).toHaveLength(0);
    const before = balance(1);
    await roundtrip(() => A.toggleChore(chore, today)); // gewinnt
    expect(all("select * from card_wins")).toHaveLength(1);
    expect(balance(1)).toBe(before + 7);
    const voucher = one("select * from redemptions where status = 'voucher'");
    expect(voucher.cost).toBe(0);
    // Haken lösen und neu setzen gibt nichts doppelt
    await A.toggleChore(chore, today);
    await A.toggleChore(chore, today);
    expect(all("select * from card_wins")).toHaveLength(1);
    expect(balance(1)).toBe(before + 7);
    await roundtrip(() => C.redeemVoucher(voucher.id as number));
    await roundtrip(() => A.resolveRedemption(voucher.id as number, false));
    expect(one("select status from redemptions where id = ?", voucher.id).status).toBe("voucher");
    await C.redeemVoucher(voucher.id as number);
    await roundtrip(() => A.resolveRedemption(voucher.id as number, true));
    expect(balance(1)).toBe(before + 7);
    await roundtrip(() => C.deleteCard(card));
  });

  it("bricht bei späteren Änderungen ab, ohne etwas anzufassen", async () => {
    await A.addListItem(1, fd({ text: "Butter" }));
    const added = last().id as number;
    await A.toggleListItem(one("select id from list_items where text='Butter'").id as number);
    const before = dump(), n = count();
    const r = await U.undoActivity(added);
    expect(r).toHaveProperty("error");
    expect((r as { error: string }).error).toContain("Eintrag abgehakt: Butter");
    expect(dump()).toBe(before);
    expect(count()).toBe(n);
  });

  it("lässt nichts verwaisen", async () => {
    await A.saveList(fd({ title: "Baumarkt" }));
    const created = last().id as number;
    await A.addListItem(one("select id from lists where title='Baumarkt'").id as number, fd({ text: "Nägel" }));
    expect(await U.undoActivity(created)).toHaveProperty("error");
  });

  it("warnt, wenn Schätze schon ausgegeben sind", async () => {
    sql.prepare("update users set active = 1 where id = 2").run();
    await A.saveChore(fd({ title: "Müll", assigneeId: "2", points: "5" }));
    await A.toggleChore(one("select id from chores where title='Müll'").id as number, today());
    const done = last().id as number;
    sql.prepare("insert into point_ledger (user_id,delta,reason,created_at) values (2,?,'Eingelöst',1)").run(-balance(2));
    expect(await U.undoActivity(done)).toHaveProperty("warn");
    expect(balance(2)).toBe(0);
    expect(await U.undoActivity(done, true)).toEqual({ ok: true });
    expect(balance(2)).toBe(-5);
  });

  it("zeichnet keine Geheimnisse auf und lässt Kinder nicht heran", async () => {
    await A.saveUser(fd({ id: "1", name: "Papa", colorKey: "teal", email: "papa@test.de", password: "neuesPasswort1", pin: "4321" }));
    const text = JSON.stringify(all("select * from audit_change"));
    expect(text).not.toMatch(/GEHEIMHASH|password_hash|pin_hash|s1\$/);
    expect(last().blocked).toContain("Passwort");
    const { createApiToken } = await import("@/lib/api-token");
    const { auditedApi } = await import("@/lib/audit");
    await auditedApi("newApiToken", 1, async () => createApiToken(1));
    expect(JSON.stringify(all("select * from audit_change"))).not.toContain("api_token");
    expect(last().blocked).toBeTruthy();
    const parent = ctx;
    ctx = { ...parent, people: [], user: { id: 2, role: "child" }, canEdit: false };
    expect(await U.undoActivity(1)).toHaveProperty("error");
    expect(await U.clearHistory()).toHaveProperty("error");
    ctx = parent;
  });

  it("Automatisches steht nicht im Verlauf, Abgelaufenes verschwindet", async () => {
    const { rollOverChores } = await import("@/lib/overdue");
    sql.prepare("insert or replace into settings (key,value) values ('carry_since','2000-01-01')").run();
    sql.prepare("insert into chores (family_id,title,days,starts_on,once_date) values (1,'alt','','2020-01-01','2020-01-01')").run();
    const n = count();
    rollOverChores(1, today());
    expect(count()).toBe(n);
    const { pruneHistory } = await import("@/lib/audit");
    sql.prepare("update audit_activity set at = 1").run();
    pruneHistory();
    expect(count()).toBe(0);
    expect(one("select count(*) n from audit_change").n).toBe(0);
  });
});

describe("Abdeckung", () => {
  it("jede Serveraktion steht im Verlauf oder ist bewusst ausgenommen", async () => {
    const { ACTIONS, NOT_AUDITED } = await import("@/lib/audit-actions");
    for (const f of fs.readdirSync("src/app").filter((f) => f.endsWith("actions.ts"))) {
      const src = fs.readFileSync(path.join("src/app", f), "utf8");
      for (const [, name] of src.matchAll(/^export async function (\w+)/gm))
        if (name !== "pickerPrepare") expect(NOT_AUDITED, `${f}: ${name} fehlt im Verlauf`).toContain(name);
      for (const [, name, action] of src.matchAll(/^export const (\w+) = audited\("(\w+)"/gm)) {
        expect(action).toBe(name);
        expect(Object.keys(ACTIONS)).toContain(name);
      }
    }
  });
});
