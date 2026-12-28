import { auditOff } from "./audit-context";
import { and, eq, gte, lte } from "drizzle-orm";
import { getDb } from "@/db";
import { schoolHolidays } from "@/db/schema";
import { addDays } from "./dates";
import { getSetting, setSetting } from "./settings";
import { isState, STATES } from "./holidays";
import type { CalItem } from "./cal";
import { explain, UserError } from "./errors";

// Datenquelle: OpenHolidays (freie Schnittstelle, ohne Konto). Basisadresse nur zum Testen überschreibbar.
const BASE = () => process.env.HOLIDAYS_API_BASE ?? "https://openholidaysapi.org";
const WEEK = 7 * 86_400_000;

export type Parsed = { name: string; startDate: string; endDate: string };

/** Liest die Antwort von /SchoolHolidays (Name bevorzugt Deutsch). */
export function parseSchoolHolidays(j: unknown): Parsed[] {
  if (!Array.isArray(j)) return [];
  const out: Parsed[] = [];
  const iso = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
  for (const r of j as { name?: { language?: string; text?: string }[]; startDate?: unknown; endDate?: unknown }[]) {
    const names = Array.isArray(r?.name) ? r.name : [];
    const name = (names.find((n) => n.language === "DE") ?? names[0])?.text?.trim();
    if (name && iso(r.startDate) && iso(r.endDate) && r.endDate >= r.startDate) out.push({ name: name.slice(0, 60), startDate: r.startDate, endDate: r.endDate });
  }
  return out;
}

/** Lädt die Ferien eines Bundeslands (letzte 2 Monate bis etwa 2,5 Jahre voraus) und ersetzt die gespeicherten. */
export function syncSchoolHolidays(state: string, today: string): Promise<number> {
  return auditOff(() => runHolidays(state, today));
}

async function runHolidays(state: string, today: string): Promise<number> {
  if (!isState(state)) throw new Error("Unbekanntes Bundesland.");
  const from = addDays(today, -60), to = addDays(today, 900); // die Schnittstelle erlaubt höchstens 1095 Tage
  const url = `${BASE()}/SchoolHolidays?countryIsoCode=DE&subdivisionCode=DE-${state}&languageIsoCode=DE&validFrom=${from}&validTo=${to}`;
  const r = await fetch(url, { signal: AbortSignal.timeout(10_000), headers: { accept: "application/json" } });
  if (!r.ok) throw new UserError(`Der Ferien-Dienst antwortet mit Fehler ${r.status}.`);
  const json = await r.json();
  const rows = parseSchoolHolidays(json);
  const db = getDb();
  // Gespeicherte Ferien nur ersetzen, wenn die Antwort auch Ferien enthält: ein geändertes Format darf nichts löschen
  const stored = db.select().from(schoolHolidays).where(and(eq(schoolHolidays.state, state), gte(schoolHolidays.endDate, today))).get();
  if (!Array.isArray(json) || (!rows.length && (json.length || stored))) throw new UserError("Der Ferien-Dienst hat unerwartet geantwortet. Die gespeicherten Ferien bleiben erhalten.");
  db.transaction((tx) => {
    tx.delete(schoolHolidays).where(and(eq(schoolHolidays.state, state), gte(schoolHolidays.endDate, from))).run();
    for (const p of rows) tx.insert(schoolHolidays).values({ state, ...p }).onConflictDoNothing().run();
  });
  setSetting(`sh_fetched_${state}`, String(Date.now()));
  setSetting(`sh_error_${state}`, "");
  return rows.length;
}

export const schoolFetchedAt = (state: string) => Number(getSetting(`sh_fetched_${state}`)) || 0;

/** Lädt bei Bedarf nach (nie geladen oder älter als 7 Tage). Fehler werden gemerkt, nicht geworfen. */
export async function ensureSchoolHolidays(state: string, today: string, force = false): Promise<{ ok: boolean; error?: string }> {
  if (!force && Date.now() - schoolFetchedAt(state) < WEEK) return { ok: true };
  try { await syncSchoolHolidays(state, today); return { ok: true }; }
  catch (e) {
    const msg = explain(e, "Der Ferien-Dienst").replace(/\.$/, "");
    setSetting(`sh_error_${state}`, msg);
    // nach einem Fehler in 6 Stunden erneut versuchen
    setSetting(`sh_fetched_${state}`, String(Date.now() - WEEK + 6 * 3_600_000));
    return { ok: false, error: msg };
  }
}

export function schoolHolidayRows(from: string, to: string, state: string) {
  return getDb().select().from(schoolHolidays)
    .where(and(eq(schoolHolidays.state, state), lte(schoolHolidays.startDate, to), gte(schoolHolidays.endDate, from))).all();
}

/** Schulferien als ganztägige, schreibgeschützte Kalendereinträge (mehrtägig). */
export function schoolHolidayItems(from: string, to: string, state: string): CalItem[] {
  return schoolHolidayRows(from, to, state).map((h) => ({
    key: `s${h.id}`, id: -1000 - h.id, readOnly: true, title: h.name, rawTitle: null, emoji: "🏖️", personIds: [], date: h.startDate,
    endDate: h.endDate > h.startDate ? h.endDate : null, startTime: null, endTime: null, allDay: true, repeat: "none", location: null,
    source: `Schulferien in ${STATES[state] ?? state}`, holiday: true, schoolHoliday: true,
  }));
}
