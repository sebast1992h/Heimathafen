import { addDays, dayIndex } from "./dates";

// ---- Tierarten und Pflegearten ----
export const KINDS = {
  fed: { label: "Gefüttert", emoji: "🍖" },
  water: { label: "Wasser", emoji: "💧" },
  walk: { label: "Gassi", emoji: "🦮" },
  litter: { label: "Klo sauber", emoji: "🧹" },
  cage: { label: "Käfig/Gehege sauber", emoji: "🧽" },
  play: { label: "Gespielt", emoji: "🎾" },
  brush: { label: "Gebürstet", emoji: "🪮" },
  waterchange: { label: "Wasser gewechselt", emoji: "🐟" },
  muck: { label: "Ausgemistet", emoji: "🧺" },
} as const;
export type KindKey = keyof typeof KINDS;
export const isKind = (k: unknown): k is KindKey => typeof k === "string" && k in KINDS;

type Tpl = { key: string; title: string; emoji: string; timeOfDay: "morning" | "day" | "evening"; days: string; kind: KindKey; minutes?: number };
type Species = { label: string; emoji: string; kinds: KindKey[]; templates: Tpl[] };
const feed = (tod: "morning" | "evening", extra = ""): Tpl => ({ key: `feed-${tod}`, title: `Füttern${extra}`, emoji: "🍖", timeOfDay: tod, days: "", kind: "fed", minutes: 5 });
const watr: Tpl = { key: "water", title: "Frisches Wasser", emoji: "💧", timeOfDay: "morning", days: "", kind: "water", minutes: 2 };

export const SPECIES: Record<string, Species> = {
  dog: { label: "Hund", emoji: "🐶", kinds: ["fed", "water", "walk", "brush"], templates: [
    { key: "walk-m", title: "Gassi morgens", emoji: "🦮", timeOfDay: "morning", days: "", kind: "walk", minutes: 30 }, feed("morning"),
    { key: "walk-d", title: "Gassi mittags", emoji: "🦮", timeOfDay: "day", days: "", kind: "walk", minutes: 20 },
    { key: "walk-e", title: "Gassi abends", emoji: "🦮", timeOfDay: "evening", days: "", kind: "walk", minutes: 30 }, feed("evening"),
    { key: "brush", title: "Fell bürsten", emoji: "🪮", timeOfDay: "evening", days: "7", kind: "brush", minutes: 10 }] },
  cat: { label: "Katze", emoji: "🐱", kinds: ["fed", "water", "litter", "play"], templates: [
    feed("morning"), feed("evening"), { key: "litter", title: "Katzenklo sauber machen", emoji: "🧹", timeOfDay: "day", days: "", kind: "litter", minutes: 5 },
    { key: "play", title: "Mit der Katze spielen", emoji: "🎾", timeOfDay: "evening", days: "", kind: "play", minutes: 10 }, watr] },
  rabbit: { label: "Kaninchen", emoji: "🐰", kinds: ["fed", "water", "cage"], templates: [
    { ...feed("morning", " (Frischfutter und Heu)") }, watr, feed("evening", " (Heu nachfüllen)"),
    { key: "cage", title: "Gehege sauber machen", emoji: "🧽", timeOfDay: "day", days: "6", kind: "cage", minutes: 20 }] },
  smallpet: { label: "Meerschweinchen und andere Kleintiere", emoji: "🐹", kinds: ["fed", "water", "cage"], templates: [
    { ...feed("morning", " (Frischfutter und Heu)") }, watr, feed("evening", " (Heu nachfüllen)"),
    { key: "cage", title: "Käfig sauber machen", emoji: "🧽", timeOfDay: "day", days: "6", kind: "cage", minutes: 20 }] },
  bird: { label: "Vogel", emoji: "🐦", kinds: ["fed", "water", "cage"], templates: [
    feed("morning"), watr, { key: "cage", title: "Käfig reinigen", emoji: "🧽", timeOfDay: "day", days: "6", kind: "cage", minutes: 15 }] },
  fish: { label: "Fische", emoji: "🐠", kinds: ["fed", "waterchange"], templates: [
    feed("morning"), { key: "wc", title: "Teilwasserwechsel", emoji: "🐟", timeOfDay: "day", days: "6", kind: "waterchange", minutes: 20 }] },
  horse: { label: "Pferd", emoji: "🐴", kinds: ["fed", "water", "muck"], templates: [
    feed("morning"), watr, feed("evening"), { key: "muck", title: "Ausmisten", emoji: "🧺", timeOfDay: "morning", days: "", kind: "muck", minutes: 30 }] },
  other: { label: "Anderes Tier", emoji: "🐾", kinds: ["fed", "water"], templates: [feed("morning"), feed("evening")] },
};
export const speciesOf = (k: string) => SPECIES[k] ?? SPECIES.other;
export const SPECIES_KEYS = Object.keys(SPECIES);

/** Vorschläge für Gesundheitsaufgaben: Titel und üblicher Abstand in Tagen. */
export const HEALTH_PRESETS: { title: string; days: number | null }[] = [
  { title: "Impfung", days: 365 }, { title: "Entwurmung", days: 90 }, { title: "Zecken- und Flohschutz", days: 30 },
  { title: "Krallen schneiden", days: 60 }, { title: "Zahnkontrolle", days: 365 }, { title: "Tierarzt-Check", days: 365 },
];

export const COST_CATEGORIES = ["Tierarzt", "Futter", "Versicherung", "Zubehör", "Pflege", "Sonstiges"];

// ---- Vertretung und Wechsel ----
export type Absence = { id?: number; userId: number; fromDate: string; toDate: string; substituteId: number | null };
export const parseIds = (s: string | null | undefined) => (s ?? "").split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0);

/** Erledigung einer abwechselnden Aufgabe: an welchem Tag, und wer war dran. */
export type Turn = { date: string; userId: number | null };
export type Assignable = { assigneeId: number | null; rotateIds?: string | null; petId?: number | null; history?: Turn[] };

/**
 * Wer ist an diesem Tag für die Aufgabe zuständig?
 * Abwechseln: die nächste Person ist erst dran, wenn die vorige erledigt hat; Abwesende werden übersprungen.
 * Feste Person bei Tieraufgaben: bei Abwesenheit die Vertretung.
 */
export function resolveAssignee(c: Assignable, date: string, absences: Absence[]): number | null {
  const away = (id: number) => absences.find((x) => x.userId === id && x.fromDate <= date && date <= x.toDate);
  const rot = parseIds(c.rotateIds);
  let base = c.assigneeId;
  if (rot.length) {
    let last: Turn | undefined;
    for (const t of c.history ?? []) {
      if (t.userId === null) continue;
      if (t.date === date) return t.userId; // schon erledigt: es bleibt bei dem, der dran war
      if (t.date < date && rot.includes(t.userId) && (!last || t.date > last.date)) last = t;
    }
    const start = last ? (rot.indexOf(last.userId!) + 1) % rot.length : 0;
    for (let i = 0; i < rot.length; i++) {
      const p = rot[(start + i) % rot.length];
      if (!away(p)) return p;
    }
    base = rot[start]; // alle weg
  }
  if (!c.petId || base == null) return base;
  return away(base)?.substituteId || base;
}

/**
 * Gehört die Aufgabe in die Tier-Ansicht? Nur Tieraufgaben ohne zuständige Person (nach Wechsel und
 * Vertretung) und nur für Tiere, die angezeigt werden; sonst bleiben sie bei der Person bzw. unter „Allgemein“.
 */
export const forPet = (c: { petId?: number | null; assigneeId: number | null }, shown: { id: number }[]) =>
  c.assigneeId === null && !!c.petId && shown.some((p) => p.id === c.petId);

export function applyAssignees<T extends Assignable>(rows: T[], date: string, absences: Absence[]): T[] {
  return rows.map((c) => {
    const a = resolveAssignee(c, date, absences);
    return a === c.assigneeId ? c : { ...c, assigneeId: a };
  });
}

// ---- Futter, Termine, Medikamente ----
/** Wie viele Tage reicht das Futter noch? null = nicht erfasst. */
export function foodLeft(p: { foodStartedOn: string | null; foodDays: number | null }, today: string): number | null {
  if (!p.foodStartedOn || !p.foodDays) return null;
  return dayIndex(addDays(p.foodStartedOn, p.foodDays)) - dayIndex(today);
}

export const daysUntil = (to: string, today: string) => dayIndex(to) - dayIndex(today);
export function nextDue(lastOn: string, everyDays: number | null): string | null { return everyDays && everyDays > 0 ? addDays(lastOn, everyDays) : null; }

export function dueText(dueOn: string, today: string): string {
  const n = daysUntil(dueOn, today);
  if (n < 0) return `seit ${-n} ${-n === 1 ? "Tag" : "Tagen"} überfällig`;
  if (n === 0) return "heute fällig";
  if (n === 1) return "morgen fällig";
  if (n <= 60) return `in ${n} Tagen`;
  return `am ${dueOn.slice(8)}.${dueOn.slice(5, 7)}.${dueOn.slice(0, 4)}`;
}

export const parseTimes = (s: string | null | undefined) => [...new Set((s ?? "").split(/[,;\s]+/).filter((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)))].sort();
export const medActiveOn = (m: { startsOn: string; endsOn: string | null; active: boolean }, d: string) => m.active && d >= m.startsOn && (!m.endsOn || d <= m.endsOn);

/** "12,50" oder "12.5" → 1250 Cent. Ungültig → null. */
export function parseEuro(s: string): number | null {
  const t = s.trim().replace(/€/g, "").replace(/\s/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(Number(t) * 100);
}
export const fmtEuro = (c: number) => `${(c / 100).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
export function parseKg(s: string): number | null {
  const t = s.trim().replace(/kg/i, "").replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,3})?$/.test(t)) return null;
  const g = Math.round(Number(t) * 1000);
  return g > 0 && g <= 1_500_000 ? g : null;
}
export const fmtKg = (g: number) => `${(g / 1000).toLocaleString("de-DE", { maximumFractionDigits: 2 })} kg`;

// ---- Erinnerungen ----
export type PetPlan = { userId: number; title: string; body: string; url: string; dedupeKey: string };

export function planHealthReminders(
  items: { id: number; petName: string; petEmoji: string; title: string; dueOn: string | null }[], parentIds: number[], today: string,
): PetPlan[] {
  const out: PetPlan[] = [];
  for (const h of items) {
    if (!h.dueOn) continue;
    const n = daysUntil(h.dueOn, today);
    const stage = n <= 0 ? "0" : n <= 3 ? "3" : n <= 14 ? "14" : null;
    if (!stage) continue;
    for (const userId of parentIds) out.push({
      userId, title: `${h.petEmoji} ${h.petName}: ${h.title}`.trim(), body: n < 0 ? `Überfällig seit ${-n} ${-n === 1 ? "Tag" : "Tagen"}` : n === 0 ? "Heute fällig" : `Fällig in ${n} ${n === 1 ? "Tag" : "Tagen"}`,
      url: "/tiere", dedupeKey: `pethealth:${h.id}:${h.dueOn}:${stage}`,
    });
  }
  return out;
}

export function planMedReminders(
  doses: { petName: string; petEmoji: string; medId: number; name: string; dose: string | null; time: string; given: boolean }[],
  parentIds: number[], today: string, nowMin: number, toMin: (t: string) => number,
): PetPlan[] {
  const out: PetPlan[] = [];
  for (const d of doses) {
    const due = toMin(d.time);
    if (d.given || nowMin < due || nowMin >= due + 120) continue;
    for (const userId of parentIds) out.push({
      userId, title: `${d.petEmoji} ${d.petName}: ${d.name}`.trim(), body: `Gabe um ${d.time} Uhr noch offen${d.dose ? ` · ${d.dose}` : ""}`, url: "/tiere", dedupeKey: `petmed:${d.medId}:${today}:${d.time}`,
    });
  }
  return out;
}

export function planFoodReminders(items: { id: number; petName: string; petEmoji: string; foodStartedOn: string | null; left: number | null }[], parentIds: number[]): PetPlan[] {
  const out: PetPlan[] = [];
  for (const p of items) {
    if (p.left === null || p.left > 5) continue;
    for (const userId of parentIds) out.push({
      userId, title: `${p.petEmoji} ${p.petName}: Futter wird knapp`.trim(), body: p.left <= 0 ? "Das Futter müsste aufgebraucht sein." : `Reicht noch etwa ${p.left} ${p.left === 1 ? "Tag" : "Tage"}.`,
      url: "/tiere", dedupeKey: `petfood:${p.id}:${p.foodStartedOn}`,
    });
  }
  return out;
}

/** Alter als Text: "3 Jahre", "5 Monate", "2 Wochen". */
export function ageText(birthday: string | null, today: string): string | null {
  if (!birthday || birthday > today) return null;
  let m = (Number(today.slice(0, 4)) - Number(birthday.slice(0, 4))) * 12 + Number(today.slice(5, 7)) - Number(birthday.slice(5, 7));
  if (today.slice(8) < birthday.slice(8)) m--;
  if (m >= 24) return `${Math.floor(m / 12)} Jahre`;
  if (m >= 12) return `1 Jahr${m % 12 ? ` ${m % 12} Mon.` : ""}`;
  if (m >= 1) return `${m} ${m === 1 ? "Monat" : "Monate"}`;
  const w = Math.floor(daysUntil(today, birthday) / 7);
  return `${Math.max(w, 0)} ${w === 1 ? "Woche" : "Wochen"}`;
}

/** Abschnitt der Aufgaben-Ansicht, in den eine Uhrzeit gehört. */
export const slotOfTime = (time: string): "morning" | "day" | "evening" => {
  const h = Number(time.slice(0, 2));
  return h < 11 ? "morning" : h < 17 ? "day" : "evening";
};
