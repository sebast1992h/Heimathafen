/** Effekte: was wo läuft, wer Geburtstag hat und wann Silvester ist. Ohne Datenbank, damit testbar. */
export const EFFECTS = [
  ["konfetti", "Konfetti beim Abhaken"],
  ["schatz", "Schatztruhe beim Einlösen"],
  ["geburtstag", "Geburtstagsballons"],
  ["silvester", "Silvesterfeuerwerk"],
] as const;
export const AUDIENCES = [["display", "Wanddisplay"], ["parent", "Eltern"], ["child", "Kinder"]] as const;
export type Effect = (typeof EFFECTS)[number][0];
export type Audience = (typeof AUDIENCES)[number][0];
export type EffectSettings = Record<Effect, Record<Audience, boolean>>;
export type EffectFlags = Record<Effect, boolean>;

/** Ohne gespeicherte Einstellung ist alles an. */
export function parseEffects(raw: string | null): EffectSettings {
  let saved: Partial<Record<string, Partial<Record<string, unknown>>>> = {};
  try { saved = JSON.parse(raw ?? "{}") ?? {}; } catch { /* kaputter Wert: alles an */ }
  return Object.fromEntries(EFFECTS.map(([k]) => [k, Object.fromEntries(AUDIENCES.map(([a]) => [a, saved[k]?.[a] !== false]))])) as EffectSettings;
}
export const audienceOf = (isDisplay: boolean, role: string): Audience => (isDisplay ? "display" : role === "child" ? "child" : "parent");
export const flagsFor = (s: EffectSettings, a: Audience) => Object.fromEntries(EFFECTS.map(([k]) => [k, s[k][a]])) as EffectFlags;

export type BirthdayPerson = { name: string; age: number | null };
type Person = { name: string; role: string; aliases?: string | null; birthday?: string | null };

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Name als ganzes Wort, auch im Genitiv („Mias Geburtstag“). */
const names = (title: string, name: string) => new RegExp(`(?<![\\p{L}])${escape(name)}(?:s|['’]s?)?(?![\\p{L}])`, "iu").test(title);

/** Wer von der Familie hat heute Geburtstag? Aus dem Geburtsdatum oder einem Geburtstag im Kalender. */
export function birthdayPeople(people: Person[], titles: string[], today: string): BirthdayPerson[] {
  return people.flatMap((p) => {
    const born = p.birthday && p.birthday.slice(5) === today.slice(5) ? p.birthday : null;
    const called = [p.name, ...(p.aliases ?? "").split(",")].map((n) => n.trim()).filter(Boolean);
    if (!born && !titles.some((t) => called.some((n) => names(t, n)))) return [];
    const age = born && p.role === "child" ? Number(today.slice(0, 4)) - Number(born.slice(0, 4)) : null;
    return [{ name: p.name, age: age && age > 0 ? age : null }];
  });
}

/**
 * Silvester nach Wanduhrzeit: am 31.12. ist der Auslöser da (abends mit Sternen),
 * in der Nacht zum 1.1. bis 6 Uhr ebenfalls. Den Rest des 1.1. steht nur der Gruß da.
 */
export function silvester(date: string, min: number): { button: boolean; stars: boolean; midnight: boolean; greeting: boolean } {
  const md = date.slice(5), eve = md === "12-31", night = md === "01-01" && min < 6 * 60;
  return { button: eve || night, stars: (eve && min >= 18 * 60) || night, midnight: md === "01-01" && min < 5, greeting: md === "01-01" };
}
