// Terminregeln: Erkennung der Stichwörter und was sie an einem Termin ändern. Läuft auch im Browser (Vorschau).
import type { CalItem } from "./cal";
import { occursOn } from "./rules";
import { addDays } from "./dates";

export type RuleLike = { id: number; keywords: string; emoji: string | null; colorKey: string | null; hint: string | null; personId: number | null; hideEvent?: boolean };
export type PackRule = RuleLike & { packTitle: string | null; packDaysBefore: number; packTime: "morning" | "day" | "evening"; packAssigneeId: number | null; packPoints: number; packApproval: boolean };

export const splitKeywords = (s: string) => s.split(",").map((k) => k.trim()).filter(Boolean);
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Nur ganze Wörter, ohne auf Groß und Klein zu achten: „Büro“ trifft nicht „Bürobedarf“. */
export function matches(keywords: string, ...titles: (string | null | undefined)[]): boolean {
  return splitKeywords(keywords).some((k) => {
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${escape(k)}(?![\\p{L}\\p{N}])`, "iu");
    return titles.some((t) => !!t && re.test(t));
  });
}

const personsFor = (rule: RuleLike, item: CalItem) => (item.personIds.length ? item.personIds : rule.personId ? [rule.personId] : []);

/** Symbol und Farbe kommen von der ersten passenden Regel (ein eigenes Symbol bleibt), Hinweise von allen. */
export function applyRules(items: CalItem[], rules: RuleLike[]): CalItem[] {
  if (!rules.length) return items;
  return items.map((item) => {
    const hit = rules.filter((r) => matches(r.keywords, item.title, item.rawTitle));
    if (!hit.length) return item;
    const hints = hit.filter((r) => r.hint).map((r) => ({ emoji: r.emoji, text: r.hint!, personIds: personsFor(r, item) }));
    return { ...item, emoji: item.emoji ?? hit.find((r) => r.emoji)?.emoji ?? null, mark: hit.find((r) => r.colorKey)?.colorKey ?? undefined, hints, hidden: hit.some((r) => r.hideEvent) };
  });
}

/** Die Tageshinweise eines Tages mit Uhrzeit; derselbe Hinweis für dieselbe Person steht nur einmal da. */
export function dayHints(items: CalItem[], day: string): { emoji: string | null; text: string; personId: number | null; time: string }[] {
  const seen = new Map<string, { emoji: string | null; text: string; personId: number | null; time: string }>();
  for (const e of items) {
    if (!e.hints?.length || !occursOn(e, day)) continue;
    const over = !e.allDay && e.endDate && e.repeat === "none" && e.endDate > e.date;
    const time = e.allDay || !e.startTime ? "" : over && day > e.date ? `bis ${e.endTime}` : `${e.startTime}${e.endTime && !over ? `–${e.endTime}` : ""} Uhr`;
    for (const h of e.hints)
      for (const personId of h.personIds.length ? h.personIds : [null]) {
        const key = `${personId}|${h.text}`, old = seen.get(key);
        if (!old) seen.set(key, { emoji: h.emoji, text: h.text, personId, time });
        else if (time && !old.time.split(", ").includes(time)) old.time = [old.time, time].filter(Boolean).join(", ");
      }
  }
  return [...seen.values()];
}

export type WantedPack = { key: string; ruleId: number; due: string; eventDate: string; assigneeId: number | null };

/** Welche Pack-Aufgaben es heute geben soll: ab dem Vortag der Fälligkeit bis zum Termintag. */
export function wantedPacks(items: CalItem[], rules: PackRule[], today: string): WantedPack[] {
  const out = new Map<string, WantedPack>();
  for (const r of rules) {
    if (!r.packTitle) continue;
    for (let i = 0; i <= r.packDaysBefore + 1; i++) {
      const day = addDays(today, i), due = addDays(day, -r.packDaysBefore);
      for (const e of items) {
        // mehrtägige Termine zählen nur am ersten Tag
        if (!occursOn(e, day) || (e.repeat === "none" && e.date !== day) || !matches(r.keywords, e.title, e.rawTitle)) continue;
        const who = r.packAssigneeId ? [r.packAssigneeId] : personsFor(r, e);
        for (const assigneeId of who.length ? who : [null]) {
          const key = `${r.id}:${day}:${e.title.toLowerCase()}:${assigneeId ?? 0}`;
          out.set(key, { key, ruleId: r.id, due, eventDate: day, assigneeId });
        }
      }
    }
  }
  return [...out.values()];
}
