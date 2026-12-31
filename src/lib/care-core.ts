// „Alle Hände an Deck“: wer denkt woran, wer macht was. Ohne Datenbank, damit testbar und im Browser nutzbar.

/** So heißt das Ganze in der Oberfläche (hier ändern, wenn dir ein anderer Name besser gefällt). */
export const CARE = { name: "Alle Hände an Deck", emoji: "💛" } as const;

export type Half = { who: string; min: number };
export type Values = { thinkWho: string; thinkMin: number; doWho: string; doMin: number };
export const EMPTY: Values = { thinkWho: "", thinkMin: 0, doWho: "", doMin: 0 };
export const OTHER = "x"; // Kinder, Großeltern, Putzhilfe …: wird nicht gezählt

export type Template = { key: string; emoji: string; title: string; think: string; do: string };
export const TEMPLATES: Template[] = [
  { key: "essen", emoji: "🍽️", title: "Essen und Einkauf", think: "Woche planen, Vorräte im Blick haben", do: "einkaufen, kochen" },
  { key: "waesche", emoji: "🧺", title: "Wäsche und Kleidung", think: "merken, was zu klein wird, Saison planen", do: "waschen, zusammenlegen, kaufen" },
  { key: "putzen", emoji: "🧹", title: "Putzen und Ordnung", think: "sehen, was fällig ist", do: "putzen, aufräumen, Müll" },
  { key: "schule", emoji: "🎒", title: "Kita und Schule", think: "Elternbriefe, Fristen, Ausflüge", do: "bringen, abholen, Taschen packen" },
  { key: "lernen", emoji: "✏️", title: "Hausaufgaben und Lernen", think: "Lernstand kennen, Tests im Kopf haben", do: "üben, begleiten" },
  { key: "gesundheit", emoji: "🩺", title: "Gesundheit", think: "Vorsorge, Impfungen, Termine vereinbaren", do: "zum Arzt gehen, krankes Kind pflegen" },
  { key: "freizeit", emoji: "⚽", title: "Freizeit und Freunde", think: "Verabredungen, Kurse, Anmeldungen", do: "fahren, begleiten" },
  { key: "feste", emoji: "🎁", title: "Geburtstage und Feste", think: "Ideen, Geschenke, Einladungen", do: "besorgen, vorbereiten, ausrichten" },
  { key: "nacht", emoji: "🌙", title: "Morgens, abends, nachts", think: "Abläufe und Bedürfnisse kennen", do: "anziehen, ins Bett bringen, nachts aufstehen" },
  { key: "troesten", emoji: "🤗", title: "Trösten und Zuhören", think: "Stimmungen bemerken, an Sorgen dranbleiben", do: "da sein, reden, vermitteln" },
  { key: "papier", emoji: "📄", title: "Papierkram und Geld", think: "Fristen, Verträge, Anträge", do: "ausfüllen, überweisen, ablegen" },
  { key: "haus", emoji: "🔧", title: "Haus, Auto, Reparaturen", think: "Mängel und Wartung im Blick haben", do: "reparieren, Handwerker betreuen" },
  { key: "tiere", emoji: "🐾", title: "Haustiere", think: "Futter, Impfungen und Betreuung im Blick haben", do: "füttern, Gassi gehen, sauber machen, Tierarzt" },
];
export const hintsFor = (key: string | null) => TEMPLATES.find((t) => t.key === key) ?? { think: "daran denken, planen, entscheiden, nachhalten", do: "alles, was man dabei sieht" };

/** Grobe Stufen pro Woche. */
export const LEVELS = [[15, "kaum"], [60, "etwas"], [180, "viel"], [420, "sehr viel"]] as const;
export const MAX_MIN = 7 * 24 * 60;
/** Stunden aus einem Eingabefeld („7,5“) in Minuten. null = leer, undefined = ungültig. */
export function parseHours(v: string): number | null | undefined {
  const s = v.trim().replace(",", ".");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 && n * 60 <= MAX_MIN ? Math.round(n * 60) : undefined;
}
export const hoursField = (min: number | null) => (min === null ? "" : String(Math.round((min / 60) * 100) / 100).replace(".", ","));

/** Schätzwerte gerundet: unter einer Stunde auf 5 Minuten, sonst auf halbe Stunden. */
export function about(min: number): string {
  if (min <= 0) return "0 Std";
  const half = Math.round(min / 30) / 2;
  if (min < 60 && half < 1) return `etwa ${Math.max(5, Math.round(min / 5) * 5)} Min`;
  return `etwa ${String(half).replace(".", ",")} Std`;
}

/** Nur die Beteiligten: Abgemeldete oder gelöschte Personen fallen heraus. */
export const idsOf = (who: string, people: number[]) => who.split(",").map(Number).filter((n) => people.includes(n));
/** Erlaubt: eine Person, alle gemeinsam oder „jemand anderes“. Sonst null. */
export function cleanWho(raw: unknown, people: number[]): string | null {
  const who = String(raw ?? "");
  if (who === "" || who === OTHER) return who;
  const ids = [...new Set(who.split(",").map(Number))].sort((a, b) => a - b);
  if (ids.some((n) => !people.includes(n)) || (ids.length > 1 && ids.length !== people.length)) return null;
  return ids.join(",");
}
export const allWho = (people: number[]) => [...people].sort((a, b) => a - b).join(",");

const halfDone = (h: Half) => h.who === OTHER || (h.who !== "" && h.min > 0);
export const think = (v: Values): Half => ({ who: v.thinkWho, min: v.thinkMin });
export const doing = (v: Values): Half => ({ who: v.doWho, min: v.doMin });
export const complete = (v?: Values | null) => !!v && halfDone(think(v)) && halfDone(doing(v));

/** Welche Hälften sehen die Eltern verschieden? Es zählt, wer genannt ist, nicht die geschätzte Zeit. */
export function differences(views: Values[]): { think: boolean; do: boolean } {
  const differ = (get: (v: Values) => string) => new Set(views.map(get)).size > 1;
  return { think: differ((v) => v.thinkWho), do: differ((v) => v.doWho) };
}
/** Gemeinsamer Vorschlag, wenn alle dieselben Personen nennen: die Zeit ist der Mittelwert. Sonst null. */
export function suggestion(views: Values[]): Values | null {
  if (!views.length || !views.every(complete)) return null;
  const d = differences(views);
  if (d.think || d.do) return null;
  const mean = (get: (v: Values) => number) => Math.max(5, Math.round(views.reduce((s, v) => s + get(v), 0) / views.length / 5) * 5);
  const { thinkWho, doWho } = views[0];
  return { thinkWho, thinkMin: thinkWho === OTHER ? 0 : mean((v) => v.thinkMin), doWho, doMin: doWho === OTHER ? 0 : mean((v) => v.doMin) };
}

export type Load = { id: number; work: number | null; think: number; do: number; total: number };
/** Wochenbild: Gemeinsames zählt zu gleichen Teilen, „jemand anderes“ gar nicht. */
export function weekOf(areas: Values[], people: { id: number; workMin: number | null }[]): Load[] {
  const ids = people.map((p) => p.id);
  const share = (h: Half, id: number) => { const w = idsOf(h.who, ids); return w.includes(id) ? h.min / w.length : 0; };
  return people.map((p) => {
    const t = areas.reduce((s, a) => s + share(think(a), p.id), 0), d = areas.reduce((s, a) => s + share(doing(a), p.id), 0);
    return { id: p.id, work: p.workMin, think: t, do: d, total: (p.workMin ?? 0) + t + d };
  });
}

/** „Mia“, „beide“, „jemand anderes“. */
export function whoText(who: string, people: { id: number; name: string }[]): string {
  if (who === OTHER) return "jemand anderes";
  const ids = idsOf(who, people.map((p) => p.id));
  if (!ids.length) return "noch offen";
  if (ids.length > 1) return ids.length === 2 && people.length === 2 ? "beide" : "alle gemeinsam";
  return people.find((p) => p.id === ids[0])!.name;
}
export const halfText = (h: Half, people: { id: number; name: string }[]) => `${whoText(h.who, people)}${idsOf(h.who, people.map((p) => p.id)).length && h.min ? `, ${about(h.min)}` : ""}`;

// ---------- Momente, Danke, Monatsrückblick ----------
export const MOMENT_MAX = 100, ANSWER_MAX = 500;
export const MOMENT_IDEAS = ["Nachts aufgestanden", "Krankes Kind versorgt", "Lange getröstet", "An etwas Wichtiges gedacht", "Termin organisiert", "Streit geschlichtet"];
export const oneLine = (s: unknown, max: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max).trim();

/** Vorschläge für den Zettel. Kurz genug für die Familienpost (140 Zeichen). */
export const thanksForArea = (title: string, part: { think: boolean; do: boolean }) => [
  ...(part.think ? [`Danke, dass du bei „${title}“ an alles denkst. 💛`] : []),
  ...(part.do ? [`Danke, dass du dich um „${title}“ kümmerst. 💛`] : []),
  "Ich sehe, was du alles machst. Danke! 💛",
];
export const thanksForMoment = (text: string) => [`Danke! „${text}“ habe ich gesehen. 💛`, "Das war nicht selbstverständlich. Danke! 💛", "Beim nächsten Mal bin ich dran. Danke! 💛"];

export const monthOf = (day: string) => day.slice(0, 7);
/** Erinnerung an den Rückblick: am ersten Sonntag im Monat ab 19 Uhr. */
export const reviewReminderDue = (day: string, weekday: number, nowMin: number) => weekday === 7 && Number(day.slice(8)) <= 7 && nowMin >= 19 * 60;
