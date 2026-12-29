import { isDate } from "./dates";
import { normalizeUrl } from "./url";

/** Welche Fotos aus Immich gezeigt werden. Alben, Favoriten und Personen ergänzen sich, Zeitraum und Ausschluss gelten für alle. */
export type ImmichPick = {
  albums: string[]; favorites: boolean; people: string[];
  notAlbums: string[]; notPeople: string[];
  period: Period; from: string; to: string; // from/to nur bei "custom", JJJJ-MM-TT oder leer
  limit: number;
};
export const PERIODS = { all: "Alle", "1": "Letzte 12 Monate", "2": "Letzte 2 Jahre", "5": "Letzte 5 Jahre", "10": "Letzte 10 Jahre", custom: "Eigener Zeitraum" } as const;
export type Period = keyof typeof PERIODS;
export const EMPTY_PICK: ImmichPick = { albums: [], favorites: false, people: [], notAlbums: [], notPeople: [], period: "all", from: "", to: "", limit: 200 };
export const LIMIT = { min: 20, max: 500, dflt: 200 };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s: unknown): s is string => typeof s === "string" && UUID.test(s);
const ids = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter(isUuid))].slice(0, 200) : []);
const date = (v: unknown) => (isDate(v) && !Number.isNaN(Date.parse(v)) ? v : "");

/** Liest eine gespeicherte oder abgeschickte Auswahl; alles Unbekannte fällt weg. Ausschließen geht vor. */
export function cleanPick(v: unknown): ImmichPick {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const n = Math.round(Number(o.limit));
  const period = typeof o.period === "string" && Object.hasOwn(PERIODS, o.period) ? (o.period as Period) : "all";
  const notAlbums = ids(o.notAlbums), notPeople = ids(o.notPeople);
  return {
    albums: ids(o.albums).filter((x) => !notAlbums.includes(x)), favorites: o.favorites === true, people: ids(o.people).filter((x) => !notPeople.includes(x)),
    notAlbums, notPeople, period, from: period === "custom" ? date(o.from) : "", to: period === "custom" ? date(o.to) : "",
    limit: Number.isFinite(n) && n > 0 ? Math.min(LIMIT.max, Math.max(LIMIT.min, n)) : LIMIT.dflt,
  };
}
/** Ohne Album, Favoriten oder Person wird bewusst nichts gezeigt, nie die ganze Mediathek. */
export const hasSource = (p: ImmichPick) => p.favorites || p.albums.length > 0 || p.people.length > 0;

/** Suchfilter für Immich ab 3.2. */
export function buildFilter(p: ImmichPick, today: string) {
  // Archiviertes ist in Immich absichtlich aus dem Blick: nur zeigen, wenn es in einem gewählten Album liegt
  const timeline = { visibility: { eq: "timeline" } };
  const or: object[] = [];
  if (p.albums.length) or.push({ albumIds: { any: p.albums }, visibility: { in: ["timeline", "archive"] } });
  if (p.favorites) or.push({ isFavorite: { eq: true }, ...timeline });
  if (p.people.length) or.push({ personIds: { any: p.people }, ...timeline });
  let from = p.from;
  if (p.period !== "all" && p.period !== "custom") from = `${Number(today.slice(0, 4)) - Number(p.period)}${today.slice(4) === "-02-29" ? "-02-28" : today.slice(4)}`;
  const takenAt = { ...(from ? { gte: `${from}T00:00:00.000Z` } : {}), ...(p.to ? { lte: `${p.to}T23:59:59.999Z` } : {}) };
  return {
    type: { eq: "IMAGE" }, trashedAt: { eq: null }, or,
    ...(Object.keys(takenAt).length ? { takenAt } : {}),
    ...(p.notAlbums.length ? { albumIds: { none: p.notAlbums } } : {}),
    ...(p.notPeople.length ? { personIds: { none: p.notPeople } } : {}),
  };
}

export const MIN_VERSION = "3.2";
export const versionOk = (major: number, minor: number) => major > 3 || (major === 3 && minor >= 2);

export const NEEDED = ["album.read", "asset.read", "asset.view", "person.read"] as const;
export const missingRights = (have: string[]) => (have.includes("all") ? [] : NEEDED.filter((n) => !have.includes(n)));
/** Der Schlüssel darf mehr als lesen. */
export const tooManyRights = (have: string[]) => have.some((h) => h === "all" || !/\.(read|view|statistics)$/.test(h));

/** Die Adresse, wie man sie im Browser sieht; ein angehängtes /api stört nicht. */
export const immichUrl = (input: string) => normalizeUrl(input)?.replace(/\/api$/, "") ?? null;
