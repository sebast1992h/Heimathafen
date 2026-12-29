import crypto from "node:crypto";

const sha = (s: string) => crypto.createHash("sha1").update(s).digest("hex");
/** Kennung eines Fotos im Zwischenspeicher. Ändert sich das Foto in Immich (z. B. Zuschnitt), ändert sie sich mit. */
export const photoKey = (a: { id: string; updatedAt: string }) => sha(`${a.id}|${a.updatedAt}`).slice(0, 16);
export const isPhotoKey = (s: unknown): s is string => typeof s === "string" && /^[a-f0-9]{16}$/.test(s);

/** Zufällige Auswahl, die einen Tag lang gleich bleibt: so wird stündlich nur geladen, was neu ist. */
export function pickOfDay<T extends { id: string }>(all: T[], day: string, limit: number): T[] {
  if (all.length <= limit) return all;
  return all.map((a) => [sha(`${day}|${a.id}`), a] as const).sort((x, y) => (x[0] < y[0] ? -1 : 1)).slice(0, limit).map(([, a]) => a);
}
