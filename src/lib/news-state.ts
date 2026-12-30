// Wer hat was schon gesehen? Je Person in den Einstellungen gemerkt.
import { getSetting, setSetting } from "./settings";
import { updateInfo } from "./update-check";
import { NEWS } from "./news";
import { isNewer, VERSION } from "./version";

export const markNewsSeen = (userId: number) => setSetting(`news_seen:${userId}`, VERSION);
export const hideUpdate = (userId: number, version: string) => setSetting(`update_hidden:${userId}`, version);

/** Der eine Hinweis über der Seite: eine neue Version geht vor ungelesenen Neuigkeiten. */
export function newsNotice(userId: number): { kind: "update"; version: string } | { kind: "news"; titles: string[] } | null {
  const newer = updateInfo().newer;
  if (newer && getSetting(`update_hidden:${userId}`) !== newer) return { kind: "update", version: newer };
  const seen = getSetting(`news_seen:${userId}`);
  // Ohne Merker (gerade aktualisiert) zählt nur die neueste Ausgabe
  const fresh = NEWS.filter((r, i) => (seen ? isNewer(r.version, seen) : i === 0));
  return fresh.length ? { kind: "news", titles: fresh.flatMap((r) => r.items.map((x) => x.title)) } : null;
}
