import { choreActiveOn } from "./rules";

/** 90 → "1 Std 30 Min", 45 → "45 Min", 120 → "2 Std". */
export function fmtMinutes(min: number): string {
  const m = Math.max(0, Math.round(min));
  const h = Math.floor(m / 60), r = m % 60;
  if (h === 0) return `${r} Min`;
  return r === 0 ? `${h} Std` : `${h} Std ${r} Min`;
}

/** Geschätzte Minuten, leer/ungültig → null. */
export function parseMinutes(v: unknown): number | null {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n > 0 ? Math.min(n, 24 * 60) : null;
}

export function parseIds(s: string | null | undefined): number[] {
  return (s ?? "").split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0);
}

type LoadChore = {
  assigneeId: number | null; days: string; startsOn: string; onceDate: string | null;
  backlog: boolean; active: boolean; estimateMinutes: number | null;
  repeatUnit?: string; repeatEvery?: number; monthRule?: string; carriedSince?: string;
};

/** Summe der geschätzten Minuten je Person (Schlüssel 0 = Allgemein) für einen Tag. */
export function dayLoad(chores: LoadChore[], date: string): Record<number, number> {
  const out: Record<number, number> = {};
  for (const c of chores) {
    if (!c.active || !c.estimateMinutes || !(c.carriedSince || choreActiveOn(c, date))) continue;
    const k = c.assigneeId ?? 0;
    out[k] = (out[k] ?? 0) + c.estimateMinutes;
  }
  return out;
}

export type BacklogSort = "manual" | "new" | "short" | "long" | "title";
export function sortBacklog<T extends { id: number; title: string; estimateMinutes: number | null; sortOrder?: number }>(items: T[], by: BacklogSort): T[] {
  const a = [...items];
  if (by === "manual") return a.sort((x, y) => (x.sortOrder ?? 0) - (y.sortOrder ?? 0) || x.id - y.id);
  if (by === "title") return a.sort((x, y) => x.title.localeCompare(y.title, "de"));
  if (by === "short") return a.sort((x, y) => (x.estimateMinutes ?? 1e9) - (y.estimateMinutes ?? 1e9) || y.id - x.id);
  if (by === "long") return a.sort((x, y) => (y.estimateMinutes ?? -1) - (x.estimateMinutes ?? -1) || y.id - x.id);
  return a.sort((x, y) => y.id - x.id);
}

/** Neue Reihenfolge nach dem Ziehen: `id` wird vor oder hinter `target` eingefügt. */
export function moveBefore(order: number[], id: number, target: number, after: boolean): number[] {
  if (id === target) return order;
  const rest = order.filter((x) => x !== id);
  const at = rest.indexOf(target);
  if (at < 0) return order;
  rest.splice(after ? at + 1 : at, 0, id);
  return rest;
}
