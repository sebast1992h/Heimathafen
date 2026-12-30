import { addDays, dayIndex, toMin } from "./dates";
import { occursOn, choreActiveOn } from "./rules";

/** Minuten seit 1970 auf der Wanduhr der Familie (kein Zeitzonen-Rechnen nötig). */
export const wallMin = (date: string, time: string) => dayIndex(date) * 1440 + toMin(time);

export type Plan = { userId: number; kind: "event" | "chore"; title: string; body: string; url: string; dedupeKey: string };
type User = { id: number; remEventMin: number; role?: string };

type Ev = {
  title: string; emoji: string | null; date: string; endDate: string | null; startTime: string | null; endTime: string | null; allDay: boolean;
  repeat: string; skipDates?: string; location: string | null; personIds: number[]; remindMin?: number | null; reminds?: { min: number; who: string; personIds: number[] }[];
};

const GRACE = 5; // so viele Minuten nach Beginn wird eine Erinnerung noch zugestellt

export function minutesText(left: number): string {
  if (left <= 0) return "Jetzt";
  if (left < 60) return `In ${left} ${left === 1 ? "Minute" : "Minuten"}`;
  const h = Math.floor(left / 60), m = left % 60;
  return `In ${h} Std${m ? ` ${m} Min` : ""}`;
}

/** Welche Termin-Erinnerungen sind jetzt fällig? Ganztägige Termine bekommen keine. */
export function planEventReminders(items: Ev[], users: User[], today: string, nowMin: number): Plan[] {
  const out: Plan[] = [];
  for (const d of [today, addDays(today, 1)]) {
    for (const e of items) {
      if (e.allDay || !e.startTime || !occursOn(e, d) || (e.endDate && e.repeat === "none" && d !== e.date)) continue; // über Nacht: nur zum Beginn
      const start = wallMin(d, e.startTime);
      if (nowMin >= start + GRACE) continue;
      const plan = (userId: number, dedupeKey: string): Plan => ({
        userId, kind: "event",
        title: `${e.emoji ?? ""} ${e.title}`.trim(),
        body: [`${minutesText(start - nowMin)} · ${e.startTime} Uhr`, e.location].filter(Boolean).join(" · "),
        url: `/kalender?v=day&d=${d}`,
        dedupeKey,
      });
      // Erinnerungen aus Terminregeln
      for (const r of e.reminds ?? []) {
        if (start - r.min > nowMin) continue;
        const parents = users.filter((u) => u.role !== "child");
        const own = users.filter((u) => r.personIds.includes(u.id));
        const who = r.who === "parents" ? parents : r.who === "event" ? (own.length ? own : parents) : users.filter((u) => u.id === Number(r.who));
        for (const u of who) out.push(plan(u.id, `ev:${d}:${e.startTime}:${e.title}`));
      }
      const targets = e.personIds.length ? users.filter((u) => e.personIds.includes(u.id)) : users;
      for (const u of targets) {
        const lead = e.remindMin ?? (u.remEventMin > 0 ? u.remEventMin : null);
        if (lead === null || lead < 0) continue;
        if (start - lead > nowMin) continue;
        out.push(plan(u.id, `ev:${d}:${e.startTime}:${e.title}`));
      }
    }
  }
  return out;
}

type Chore = { id: number; title: string; emoji: string | null; points: number; assigneeId: number | null; remindTime: string | null; days: string; startsOn: string; onceDate: string | null; backlog: boolean; active: boolean; repeatUnit?: string; repeatEvery?: number; monthRule?: string; carriedSince?: string };

/** Aufgaben mit Erinnerungszeit, die um diese Zeit noch offen sind (bis 3 Stunden nach der Zeit). */
export function planChoreReminders(chores: Chore[], loginIds: Set<number>, doneIds: Set<number>, today: string, nowMin: number): Plan[] {
  const out: Plan[] = [];
  for (const c of chores) {
    if (!c.active || !c.remindTime || !c.assigneeId || !loginIds.has(c.assigneeId) || doneIds.has(c.id) || !(c.carriedSince || choreActiveOn(c, today))) continue;
    const due = wallMin(today, c.remindTime);
    if (nowMin < due || nowMin >= due + 180) continue;
    out.push({
      userId: c.assigneeId, kind: "chore", title: `${c.emoji ?? ""} ${c.title}`.trim(),
      body: `Noch offen${c.points ? ` · +${c.points} Punkte` : ""}`, url: "/aufgaben", dedupeKey: `chore:${c.id}:${today}`,
    });
  }
  return out;
}
