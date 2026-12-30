// Terminregeln: Erkennung der Stichwörter und was sie an einem Termin ändern. Läuft auch im Browser (Vorschau).
import type { CalItem } from "./cal";
import { occursOn } from "./rules";
import { addDays } from "./dates";
import type { RuleTask } from "@/db/schema";

export type RuleLike = {
  id: number; keywords: string; emoji: string | null; colorKey: string | null; hint: string | null; personId: number | null; hideEvent?: boolean;
  onlyPersons?: string; partial?: boolean; noSchool?: boolean; remindMin?: number | null; remindWho?: string;
};
export type PackRule = RuleLike & { tasks: RuleTask[] };
/** So lange rückwärts wird nach Terminen für Aufgaben „danach“ gesucht. */
export const AFTER_LOOKBACK = 30;

export const idList = (s: string | undefined) => (s ? s.split(",").map(Number).filter(Boolean) : []);
export const splitKeywords = (s: string) => s.split(",").map((k) => k.trim()).filter(Boolean);
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Ganze Wörter (oder auf Wunsch Wortteile), ohne auf Groß und Klein zu achten: „Büro“ trifft sonst nicht „Bürobedarf“. */
export function matches(keywords: string, titles: (string | null | undefined)[], partial = false): boolean {
  return splitKeywords(keywords).some((k) => {
    const re = new RegExp(partial ? escape(k) : `(?<![\\p{L}\\p{N}])${escape(k)}(?![\\p{L}\\p{N}])`, "iu");
    return titles.some((t) => !!t && re.test(t));
  });
}

/** Trifft die Regel den Termin? Dann die Personen, für die sie gilt (leer = keine bestimmte), sonst null. */
export function hitPersons(rule: RuleLike, item: CalItem): number[] | null {
  if (!matches(rule.keywords, [item.title, item.rawTitle], rule.partial)) return null;
  const only = idList(rule.onlyPersons);
  if (only.length) {
    const both = item.personIds.filter((p) => only.includes(p));
    return both.length ? both : null;
  }
  return item.personIds.length ? item.personIds : rule.personId ? [rule.personId] : [];
}

/** Symbol und Farbe kommen von der ersten passenden Regel (ein eigenes Symbol bleibt), alles andere von allen. */
export function applyRules(items: CalItem[], rules: RuleLike[]): CalItem[] {
  if (!rules.length) return items;
  return items.map((item) => {
    const hit = rules.flatMap((r) => { const persons = hitPersons(r, item); return persons ? [{ r, persons }] : []; });
    if (!hit.length) return item;
    const off = hit.filter((h) => h.r.noSchool);
    return {
      ...item,
      emoji: item.emoji ?? hit.find((h) => h.r.emoji)?.r.emoji ?? null,
      mark: hit.find((h) => h.r.colorKey)?.r.colorKey ?? undefined,
      hidden: hit.some((h) => h.r.hideEvent),
      hints: hit.filter((h) => h.r.hint).map((h) => ({ emoji: h.r.emoji, text: h.r.hint!, personIds: h.persons })),
      offFor: off.length ? (off.some((h) => !h.persons.length) ? [] : [...new Set(off.flatMap((h) => h.persons))]) : undefined,
      reminds: hit.filter((h) => h.r.remindMin != null).map((h) => ({ min: h.r.remindMin!, who: h.r.remindWho ?? "event", personIds: h.persons })),
    };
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

export type WantedPack = { key: string; ruleId: number; task: RuleTask; due: string; eventDate: string; assigneeId: number | null };

/** Der erste Teil des Schlüssels; die Aufgabe 0 (aus 0.23) behält die alte Form. */
export const keyHead = (ruleId: number, task: Pick<RuleTask, "id" | "after">) => `${ruleId}${task.id ? `.${task.id}` : ""}${task.after ? "a" : ""}`;

/** Welche Aufgaben aus Regeln es heute geben soll. „Davor“ endet mit dem Termintag, „danach“ reicht zurück. */
export function wantedPacks(items: CalItem[], rules: PackRule[], today: string): WantedPack[] {
  const out = new Map<string, WantedPack>();
  for (const r of rules) {
    for (const task of r.tasks) {
      const first = task.after ? -AFTER_LOOKBACK - task.days : 0, last = task.after ? 1 : task.days + 1;
      for (let i = first; i <= last; i++) {
        const day = addDays(today, i);
        for (const e of items) {
          // mehrtägige Termine zählen nur einmal: davor ab dem ersten, danach ab dem letzten Tag
          if (!occursOn(e, day) || (e.repeat === "none" && e.date !== day)) continue;
          const persons = hitPersons(r, e);
          if (!persons) continue;
          const due = task.after ? addDays(e.repeat === "none" ? e.endDate ?? day : day, task.days) : addDays(day, -task.days);
          const who = task.assigneeId ? [task.assigneeId] : persons;
          for (const assigneeId of who.length ? who : [null]) {
            const key = `${keyHead(r.id, task)}:${day}:${e.title.toLowerCase()}:${assigneeId ?? 0}`;
            out.set(key, { key, ruleId: r.id, task, due, eventDate: day, assigneeId });
          }
        }
      }
    }
  }
  return [...out.values()];
}
