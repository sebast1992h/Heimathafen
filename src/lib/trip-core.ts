// Regeln für Packlisten (ohne Datenbank, gut testbar).
import { dayIndex, dowLabel, fmtDM } from "./dates";

/** So heißt das Ganze in der Oberfläche. */
export const TRIP = { one: "Packliste", many: "Packlisten", emoji: "🧳" } as const;

export const GROUPS = [
  { key: "baby", label: "Baby" },
  { key: "toddler", label: "Kleinkind" },
  { key: "child", label: "Kind" },
  { key: "teen", label: "Teenager" },
  { key: "adult", label: "Erwachsene" },
] as const;
export type Group = (typeof GROUPS)[number]["key"];
export const isGroup = (k: unknown): k is Group => GROUPS.some((g) => g.key === k);

export const PHASES = [
  { key: "before", label: "Vorher erledigen", short: "Vorher" },
  { key: "pack", label: "Einpacken", short: "Einpacken" },
  { key: "last", label: "Kurz vor Abfahrt", short: "Vor Abfahrt" },
] as const;
export type Phase = (typeof PHASES)[number]["key"];
export const isPhase = (k: unknown): k is Phase => PHASES.some((p) => p.key === k);

export const WEATHERS = [
  { key: "rain", label: "Regen", emoji: "🌧️" },
  { key: "cold", label: "Kälte", emoji: "🥶" },
  { key: "hot", label: "Hitze", emoji: "☀️" },
  { key: "snow", label: "Schnee", emoji: "❄️" },
] as const;
export type WeatherKey = (typeof WEATHERS)[number]["key"];
export const isWeatherKey = (k: unknown): k is WeatherKey => WEATHERS.some((w) => w.key === k);

export type Scope = "each" | "once" | "pet" | "pet_home";
export const isScope = (k: unknown): k is Scope => k === "each" || k === "once" || k === "pet" || k === "pet_home";

// ---- Alter und Dauer ----
/** Vollendete Lebensjahre an einem Tag (vor der Geburt: 0). */
export function ageOn(birthday: string, on: string): number {
  const y = Number(on.slice(0, 4)) - Number(birthday.slice(0, 4));
  return Math.max(0, on.slice(5) < birthday.slice(5) ? y - 1 : y);
}

/** Altersgruppe am Abreisetag. Ohne Geburtsdatum: Elternkonten sind erwachsen, Kinderprofile „Kind“. */
export function ageGroup(p: { birthday: string | null; role: string }, on: string): Group {
  if (!p.birthday) return p.role === "child" ? "child" : "adult";
  const a = ageOn(p.birthday, on);
  return a < 1 ? "baby" : a < 4 ? "toddler" : a < 12 ? "child" : a < 18 ? "teen" : "adult";
}

/** Reisetage, An- und Abreisetag zählen mit. */
export const tripDays = (from: string, to: string) => dayIndex(to) - dayIndex(from) + 1;

/** Menge: fest oder pro Tag, aufgerundet, mindestens 1, höchstens bis zur Obergrenze. */
export function qtyFor(g: { amount: number; perDay: boolean; maxQty: number | null }, days: number): number {
  // 0.07 * 100 ergibt 7.000000000000001 und würde sonst zu 8
  const raw = Math.ceil((g.perDay ? g.amount * days : g.amount) - 1e-9);
  return Math.max(1, g.maxQty ? Math.min(raw, g.maxQty) : raw);
}

// ---- Packliste erzeugen ----
export type GearRule = {
  id: number; name: string; categoryId: number | null; scope: Scope; groups: Group[]; userIds: number[]; species: string[]; petIds?: number[];
  amount: number; perDay: boolean; maxQty: number | null; phase: Phase; overnight: boolean; always: boolean; typeIds: number[]; weather: WeatherKey | null;
};
export type PersonIn = { id: number; group: Group };
export type PetIn = { id: number; name: string; species: string };
export type TripInput = { from: string; to: string; typeIds: number[]; people: PersonIn[]; pets: PetIn[]; petsHome: PetIn[] };
export type GenItem = { gearId: number; name: string; categoryId: number | null; qty: number; phase: Phase; userId: number | null; petId: number | null };

export const normName = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
type Keyed = { name: string; userId: number | null; petId: number | null };
/** Gleicher Name für dieselbe Person (oder dasselbe Tier) ist derselbe Eintrag. */
export const itemKey = (i: Keyed) => `${i.userId ? `u${i.userId}` : i.petId ? `p${i.petId}` : "alle"}|${normName(i.name)}`;

/** Passt der Vorlagen-Eintrag zu Reiseart und Dauer? */
export const gearFits = (g: GearRule, t: Pick<TripInput, "from" | "to" | "typeIds">) =>
  (!g.overnight || t.to > t.from) && (g.always || g.typeIds.some((id) => t.typeIds.includes(id)));

/**
 * Wendet die Vorlagen auf eine Reise an. Ohne `weather` kommen nur Einträge ohne Wetterbedingung,
 * mit `weather` nur die Vorschläge für dieses Wetter.
 */
export function generate(gear: GearRule[], t: TripInput, weather: WeatherKey | null = null): GenItem[] {
  const days = tripDays(t.from, t.to);
  const out = new Map<string, GenItem>();
  const add = (g: GearRule, name: string, userId: number | null, petId: number | null) => {
    const it: GenItem = { gearId: g.id, name, categoryId: g.categoryId, qty: qtyFor(g, days), phase: g.phase, userId, petId };
    const k = itemKey(it), ex = out.get(k);
    if (!ex) out.set(k, it);
    else if (it.qty > ex.qty) ex.qty = it.qty; // doppelt: größere Menge gewinnt
  };
  for (const g of gear) {
    if (g.weather !== weather || !gearFits(g, t)) continue;
    const limited = g.groups.length > 0 || g.userIds.length > 0;
    const forPerson = (p: PersonIn) => !limited || g.groups.includes(p.group) || g.userIds.includes(p.id);
    const forPet = (p: PetIn) => g.petIds?.length ? g.petIds.includes(p.id) : !g.species.length || g.species.includes(p.species);
    if (g.scope === "each") for (const p of t.people) { if (forPerson(p)) add(g, g.name, p.id, null); }
    else if (g.scope === "once") { if (!limited || t.people.some(forPerson)) add(g, g.name, null, null); }
    else if (g.scope === "pet") for (const p of t.pets) { if (forPet(p)) add(g, g.name, null, p.id); }
    else for (const p of t.petsHome) if (forPet(p)) add(g, `${g.name} (${p.name})`, null, p.id);
  }
  return [...out.values()];
}

// ---- Reise geändert: was ändert sich an der Liste? ----
export type ExistingItem = Keyed & {
  id: number; gearId: number | null; qty: number; origin: "template" | "manual" | "weather"; checked: boolean; edited: boolean; dismissed: boolean;
};
export type TripUpdate = { add: GenItem[]; qty: { id: number; qty: number }[]; remove: number[] };

/**
 * Vergleicht die bestehende Liste mit dem, was die Vorlagen jetzt ergäben.
 * Abgehakte, selbst ergänzte und von Hand geänderte Einträge bleiben unberührt, von Hand entfernte kommen nicht zurück.
 */
export function planUpdate(existing: ExistingItem[], desired: GenItem[]): TripUpdate {
  const left = new Set(existing);
  const plan: TripUpdate = { add: [], qty: [], remove: [] };
  const rest: GenItem[] = [];
  const settle = (e: ExistingItem, d: GenItem) => {
    left.delete(e);
    if (e.origin === "template" && !e.checked && !e.edited && !e.dismissed && e.qty !== d.qty) plan.qty.push({ id: e.id, qty: d.qty });
  };
  // Erst über den Namen zuordnen, dann über die Vorlage (übersteht Umbenennen auf beiden Seiten)
  for (const d of desired) {
    const e = [...left].find((x) => itemKey(x) === itemKey(d));
    if (e) settle(e, d); else rest.push(d);
  }
  for (const d of rest) {
    const e = [...left].find((x) => x.gearId === d.gearId && x.userId === d.userId && x.petId === d.petId);
    if (e) settle(e, d); else plan.add.push(d);
  }
  for (const e of left) if (e.origin === "template" && !e.checked && !e.edited && !e.dismissed) plan.remove.push(e.id);
  return plan;
}

// ---- Anzeige ----
export type Count = { done: number; total: number };
export function countItems(items: { checked: boolean; phase: Phase }[], phase?: Phase): Count {
  const l = phase ? items.filter((i) => i.phase === phase) : items;
  return { done: l.filter((i) => i.checked).length, total: l.length };
}
export const percent = (c: Count) => (c.total ? Math.round((c.done / c.total) * 100) : 0);

/** "heute", "morgen", "noch 5 Tage"; nach der Abreise null. */
export function countdownText(from: string, today: string): string | null {
  const n = dayIndex(from) - dayIndex(today);
  return n < 0 ? null : n === 0 ? "heute" : n === 1 ? "morgen" : `noch ${n} Tage`;
}

/** "17.–24.07.", "30.01.–03.02." oder "01.08.", bei anderem Jahr mit Jahreszahl. */
export function rangeText(from: string, to: string, today: string): string {
  const year = to.slice(0, 4) !== today.slice(0, 4) ? to.slice(0, 4) : "";
  if (from === to) return `${fmtDM(from)}${year}`;
  return `${from.slice(0, 7) === to.slice(0, 7) ? `${from.slice(8)}.` : fmtDM(from)}–${fmtDM(to)}${year}`;
}

export const COUNTDOWN_DAYS = 30; // ab so vielen Tagen vorher zeigt die Kopfzeile den Countdown
export const REVIEW_DAYS = 14; // so lange wird nach der Reise zum Rückblick eingeladen, danach Archiv
export type TripState = "planned" | "review" | "archive";
export function tripState(t: { toDate: string; reviewedAt: number | null; archivedAt: number | null }, today: string): TripState {
  if (t.archivedAt) return "archive";
  if (today <= t.toDate) return "planned";
  return t.reviewedAt || dayIndex(today) - dayIndex(t.toDate) > REVIEW_DAYS ? "archive" : "review";
}

// ---- Rückblick ----
/** Was hieße „nicht mehr vorschlagen“ für diesen Vorlagen-Eintrag? Nur die Reisearten dieser Reise verlieren ihn; bleibt keine übrig oder gehört er zur Grundausstattung, entfällt er ganz. */
export function dropPlan(g: Pick<GearRule, "always" | "typeIds">, tripTypeIds: number[]): { types: number[] } | "delete" | null {
  if (g.always) return "delete";
  const types = g.typeIds.filter((t) => tripTypeIds.includes(t));
  return !types.length ? null : types.length === g.typeIds.length ? "delete" : { types };
}
/** Wiederherstellen geht nur, solange die Reise nicht ohnehin schon von selbst ins Archiv gehört. */
export const canRestore = (toDate: string, today: string) => tripState({ toDate, reviewedAt: null, archivedAt: null }, today) !== "archive";

// ---- Wetter am Reiseziel ----
export type WeatherDay = { date: string; max: number; min: number; rain: number; code: number };
const isSnow = (c: number) => (c >= 71 && c <= 77) || c === 85 || c === 86;
const isRain = (c: number) => (c >= 61 && c <= 67) || (c >= 80 && c <= 82) || c >= 95;
/** An welchen Tagen trifft welches Wetter zu? Schwellen wie beim Kleidungshinweis: Regenrisiko ab 50 %, bis 10° kalt, über 24° heiß. */
export function weatherNeeds(days: WeatherDay[]): { key: WeatherKey; days: WeatherDay[] }[] {
  const tests: Record<WeatherKey, (d: WeatherDay) => boolean> = {
    rain: (d) => !isSnow(d.code) && (d.rain >= 50 || isRain(d.code)), cold: (d) => d.max <= 10, hot: (d) => d.max > 24, snow: (d) => isSnow(d.code),
  };
  return WEATHERS.map((w) => ({ key: w.key, days: days.filter(tests[w.key]) })).filter((x) => x.days.length > 0);
}
/** "Regen am Do und Fr (bis 70 %)", ab vier Tagen "Regen an 5 Tagen …" */
export function weatherText(n: { key: WeatherKey; days: WeatherDay[] }): string {
  const label = WEATHERS.find((w) => w.key === n.key)!.label, names = n.days.map((d) => `${dowLabel(d.date)} ${fmtDM(d.date)}`);
  const when = names.length > 3 ? `an ${names.length} Tagen` : `am ${names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} und ${names.at(-1)}`}`;
  const risk = Math.max(...n.days.map((d) => d.rain));
  const info = n.key === "rain" ? (risk >= 50 ? ` (Risiko bis ${risk} %)` : "") : n.key === "hot" ? ` (bis ${Math.max(...n.days.map((d) => d.max))}°)` : ` (nachts bis ${Math.min(...n.days.map((d) => d.min))}°)`;
  return `${label} ${when}${info}`;
}

// ---- Erinnerungen an die Eltern ----
export const REMIND_FROM_MIN = 17 * 60; // ab 17 Uhr, wenn abends gepackt wird
export type TripForReminder = { id: number; title: string; emoji: string | null; from: string; createdToday: boolean; openBefore: string[]; openPack: number; openLast: number };
export type TripReminder = { userId: number; title: string; body: string; url: string; dedupeKey: string };
/** 7 Tage, 2 Tage und 1 Tag vor der Abreise, je Stufe einmal und nur, wenn noch etwas offen ist. Kurzfristig angelegte Reisen lösen nur die passende Stufe aus. */
export function planTripReminders(list: TripForReminder[], parentIds: number[], today: string, nowMin: number): TripReminder[] {
  const out: TripReminder[] = [];
  if (nowMin < REMIND_FROM_MIN) return out;
  for (const t of list) {
    const n = dayIndex(t.from) - dayIndex(today);
    const stage = n < 1 || n > 7 ? null : n === 1 ? "1" : n === 2 ? "2" : "7";
    if (!stage || (t.createdToday && n > 1)) continue; // gerade erst angelegt: noch nicht drängeln
    if (!t.openBefore.length && !t.openPack && !(stage === "1" && t.openLast)) continue;
    const things = (k: number) => (k === 1 ? "1 Eintrag" : `${k} Einträge`);
    const parts = [
      t.openBefore.length ? `Vorher erledigen: ${t.openBefore.slice(0, 3).join(", ")}${t.openBefore.length > 3 ? ` und ${t.openBefore.length - 3} weitere` : ""}` : "",
      t.openPack ? `${things(t.openPack)} einzupacken` : "",
      stage === "1" && t.openLast ? `${things(t.openLast)} kurz vor Abfahrt` : "",
    ].filter(Boolean);
    for (const userId of parentIds)
      out.push({ userId, title: `${t.emoji ?? TRIP.emoji} ${t.title}: ${n === 1 ? "morgen geht’s los" : `noch ${n} Tage`}`, body: parts.join(" · "), url: `/listen/packen/${t.id}`, dedupeKey: `trip:${t.id}:${t.from}:${stage}` });
  }
  return out;
}

const num = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",");
/** "1 pro Tag, höchstens 7" oder "2 Stück" */
export function amountText(g: { amount: number; perDay: boolean; maxQty: number | null }): string {
  return `${num(g.amount)} ${g.perDay ? "pro Tag" : "Stück"}${g.perDay && g.maxQty ? `, höchstens ${g.maxQty}` : ""}`;
}

/** Für wen gilt der Eintrag? "alle Personen", "alle außer Baby", "einmal für alle, wenn Baby oder Kleinkind mitkommt" */
export function audienceText(g: Pick<GearRule, "scope" | "groups" | "userIds" | "species" | "petIds">, nameOf: (id: number) => string | undefined, speciesLabel: (k: string) => string, petName: (id: number) => string | undefined = () => undefined): string {
  if (g.scope === "pet" || g.scope === "pet_home") {
    const s = g.petIds?.length
      ? g.petIds.map(petName).filter((n): n is string => !!n).join(", ") || "niemand (Tier nicht mehr da)"
      : g.species.map(speciesLabel).join(", ");
    return g.scope === "pet" ? s || "jedes Haustier" : `${s || "Haustier"} bleibt zu Hause`;
  }
  const labels = GROUPS.filter((x) => g.groups.includes(x.key)).map((x) => x.label);
  const names = g.userIds.map(nameOf).filter((n): n is string => !!n);
  const missing = GROUPS.filter((x) => !g.groups.includes(x.key)).map((x) => x.label);
  const who = labels.length && !names.length && missing.length === 1 ? `alle außer ${missing[0]}` : [...labels, ...names].join(", ");
  if (!who && g.userIds.length) return "niemand (Profil gelöscht)";
  if (g.scope === "once") return who ? `einmal, wenn dabei: ${who}` : "einmal für alle";
  return who || "alle Personen";
}
