"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { calendarSources, googleAccounts } from "@/db/schema";
import sharp from "sharp";
import { audited } from "@/lib/audit";
import { getContext } from "@/lib/auth";
import { getAiSettings, refreshModels, runAi, saveAi } from "@/lib/ai";
import { applyItems, checkItems, markDuplicates } from "@/lib/ai-apply";
import { instructions, isKind, isProvider, toItems, type Item, type Kind, type Provider } from "@/lib/ai-core";
import { AiError, type Material } from "@/lib/ai-provider";
import { nowIn } from "@/lib/dates";
import { buildGoogleEvent, composeTitle } from "@/lib/gcal-write";
import { createGoogleEvent, getWriteTargets, WriteError } from "@/lib/google";
import type { Result } from "@/lib/types";

const fail = (error: string) => ({ error });
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const MAX_FILE = 5 * 1024 * 1024, MAX_TEXT = 12_000;

/** Nur Eltern am eigenen Gerät, nie am Wanddisplay. */
async function parent() {
  const ctx = await getContext();
  if (!ctx) redirect("/login");
  return ctx.canEdit && !ctx.isDisplay ? ctx : null;
}
const PARENTS = fail("Das geht nur für Eltern am eigenen Gerät.");
const weekdayName = (date: string) => new Intl.DateTimeFormat("de-DE", { weekday: "long", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));

export const saveAiSettings = audited("saveAiSettings", async (fd: FormData): Promise<Result> => {
  if (!(await parent())) return PARENTS;
  const provider = str(fd, "provider");
  if (!isProvider(provider)) return fail("Bitte einen Anbieter wählen.");
  const pick = { mistral: str(fd, "model_mistral"), claude: str(fd, "model_claude") };
  if (Object.values(pick).some((m) => m && !/^[\w.:-]{2,100}$/.test(m))) return fail("Bitte ein Modell wählen.");
  const limit = Number(str(fd, "limit").replace(",", "."));
  if (!Number.isFinite(limit) || limit < 0 || limit > 1000) return fail("Bitte ein Limit zwischen 0 und 1000 USD eingeben.");
  const keys: Partial<Record<Provider, string>> = {}, remove: Provider[] = [];
  for (const p of ["mistral", "claude"] as const) {
    const k = str(fd, `key_${p}`);
    if (k && !/^[\x21-\x7e]{8,300}$/.test(k)) return fail("Der API-Schlüssel sieht nicht richtig aus.");
    if (k) keys[p] = k;
    else if (fd.get(`remove_${p}`) === "on") remove.push(p);
  }
  const on = fd.get("on") === "on";
  const current = getAiSettings().has;
  if (on && !keys[provider] && (!current[provider] || remove.includes(provider))) return fail("Zum Einschalten fehlt der API-Schlüssel des gewählten Anbieters.");
  saveAi({ on, provider, pick, eu: fd.get("eu") === "on", websearch: fd.get("websearch") === "on", limit, keys, remove });
  // Neuer Schlüssel oder noch keine Liste: gleich nachsehen. Scheitert das, hilft später „Modelle aktualisieren“.
  const now = getAiSettings();
  for (const p of ["mistral", "claude"] as const) if (now.has[p] && (keys[p] || (p === provider && !now.models[p].list.length))) await refreshModels(p).catch(() => {});
  revalidatePath("/", "layout");
  return { ok: true };
});

export async function refreshAiModels(provider: string): Promise<{ ok: true; found: number } | { error: string }> {
  if (!(await parent())) return PARENTS;
  if (!isProvider(provider) || !getAiSettings().has[provider]) return fail("Dafür fehlt ein gespeicherter API-Schlüssel.");
  try {
    const found = await refreshModels(provider);
    revalidatePath("/verwaltung");
    return { ok: true, found };
  } catch (e) {
    return fail(e instanceof AiError ? e.message : "Die Modell-Liste ist gerade nicht abrufbar.");
  }
}

export async function testAi(): Promise<{ ok: true; found: number } | { error: string }> {
  const ctx = await parent();
  if (!ctx) return PARENTS;
  const today = nowIn(ctx.tz).date;
  try {
    const r = await runAi("post", instructions("post", today, weekdayName(today), []), { text: "Morgen um 15 Uhr ist Zahnarzt." });
    revalidatePath("/verwaltung");
    return { ok: true, found: toItems("post", r.data, []).length };
  } catch (e) {
    return fail(e instanceof AiError ? e.message : "Der Test ist fehlgeschlagen.");
  }
}

/** Foto, PDF oder Text auswerten. Gespeichert wird nichts außer dem Verbrauch. */
export async function aiAnalyze(fd: FormData): Promise<{ ok: true; items: Item[]; usd: number } | { error: string }> {
  const ctx = await parent();
  if (!ctx) return PARENTS;
  const kind = str(fd, "kind");
  if (!isKind(kind)) return fail("Bitte wählen, was erfasst werden soll.");
  const pupilId = Number(fd.get("personId")) || 0;
  if (kind === "timetable" && !ctx.people.some((p) => p.id === pupilId && p.inSchool)) return fail("Bitte ein Schulkind wählen.");
  const material: Material = {};
  const file = fd.get("file");
  if (file instanceof File && file.size) {
    if (file.size > MAX_FILE) return fail("Die Datei ist größer als 5 MB.");
    const buf = Buffer.from(await file.arrayBuffer());
    if (buf.subarray(0, 5).toString("latin1") === "%PDF-") material.pdf = buf;
    else {
      try {
        // Neu kodiert: Ausrichtung übernommen, Standort und andere Angaben entfernt, verkleinert
        material.image = await sharp(buf, { limitInputPixels: 80_000_000 }).rotate().resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true })
          .flatten({ background: "#fff" }).jpeg({ quality: 85 }).toBuffer();
      } catch {
        return fail("Die Datei ist weder ein lesbares Foto noch ein PDF.");
      }
    }
  }
  const text = str(fd, "text");
  if (text.length > MAX_TEXT) return fail("Der Text ist zu lang.");
  if (text) material.text = text;
  if (!material.text && !material.image && !material.pdf) return fail("Bitte ein Foto, ein PDF oder einen Text angeben.");
  const today = nowIn(ctx.tz).date;
  try {
    const names = ctx.people.map((p) => p.name.split(/\s+/)[0]);
    const r = await runAi(kind, instructions(kind, today, weekdayName(today), names), material);
    const people = ctx.people.map((p) => ({ id: p.id, name: p.name.split(/\s+/)[0] }));
    const items = markDuplicates(ctx.family.id, toItems(kind, r.data, people), pupilId);
    if (!items.length) return fail("Darin wurde nichts Passendes gefunden.");
    return { ok: true, items, usd: r.usd };
  } catch (e) {
    return fail(e instanceof AiError ? e.message : "Die Auswertung ist fehlgeschlagen.");
  }
}

export const applyCapture = audited("applyCapture", async (kind: Kind, items: unknown, pupilId: number): Promise<{ ok: true; added: number } | { error: string }> => {
  const ctx = await parent();
  if (!ctx) return PARENTS;
  if (!isKind(kind)) return fail("Unbekannte Art.");
  const r = applyItems({ familyId: ctx.family.id, userId: ctx.user.id, today: nowIn(ctx.tz).date, people: ctx.people }, kind, items, Number(pupilId) || 0);
  if ("ok" in r) revalidatePath("/", "layout");
  return r;
});

/**
 * Die ausgewählten Termine in einen Google-Kalender schreiben. Eigene Aktion, weil der Verlauf das nicht zurücknehmen kann.
 * Geprüft wird die ganze Auswahl, bevor das Erste geschrieben wird. `failed`: ab hier ging nichts mehr.
 */
export const applyGoogleCapture = audited("applyGoogleCapture", async (items: unknown, target: string): Promise<{ ok: true; added: number; failed?: string } | { error: string }> => {
  const ctx = await parent();
  if (!ctx) return PARENTS;
  const sourceId = target.startsWith("g:") && getWriteTargets(ctx.family.id).targets.some((t) => t.value === target) ? Number(target.slice(2)) : 0;
  const src = sourceId ? getDb().select({ s: calendarSources }).from(calendarSources).innerJoin(googleAccounts, eq(calendarSources.accountId, googleAccounts.id))
    .where(and(eq(calendarSources.id, sourceId), eq(googleAccounts.familyId, ctx.family.id))).get()?.s : undefined;
  if (!src) return fail("Der Google-Kalender wurde nicht gefunden.");
  const checked = checkItems({ familyId: ctx.family.id, userId: ctx.user.id, today: nowIn(ctx.tz).date, people: ctx.people }, "post", items, 0);
  if ("error" in checked) return checked;
  let added = 0, failed: string | undefined;
  for (const i of checked.items) {
    if (i.type !== "event") continue;
    const names = ctx.people.filter((p) => p.id === i.personId).map((p) => p.name);
    try {
      await createGoogleEvent(sourceId, buildGoogleEvent({
        title: composeTitle(i.title, names, src.mode), date: i.date, endDate: i.endDate || null,
        startTime: i.startTime || null, endTime: i.startTime ? i.endTime : null, allDay: !i.startTime, repeat: "none", location: i.location || null,
      }, ctx.tz));
      added++;
    } catch (e) {
      failed = e instanceof WriteError ? e.message : "Der Termin konnte nicht nach Google geschrieben werden.";
      break;
    }
  }
  if (added) revalidatePath("/", "layout");
  else if (failed) return fail(failed);
  return { ok: true, added, failed };
});
