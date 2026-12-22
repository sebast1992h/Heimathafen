import { addDays } from "./dates";

export const STATES: Record<string, string> = {
  BW: "Baden-Württemberg", BY: "Bayern", BE: "Berlin", BB: "Brandenburg", HB: "Bremen", HH: "Hamburg", HE: "Hessen",
  MV: "Mecklenburg-Vorpommern", NI: "Niedersachsen", NW: "Nordrhein-Westfalen", RP: "Rheinland-Pfalz", SL: "Saarland",
  SN: "Sachsen", ST: "Sachsen-Anhalt", SH: "Schleswig-Holstein", TH: "Thüringen",
};
export const DEFAULT_STATE = "SH";
export const isState = (s: unknown): s is string => typeof s === "string" && s in STATES;

/** Ostersonntag als "YYYY-MM-DD" (Gaußsche Osterformel in der Variante von Meeus/Jones/Butcher). */
export function easter(year: number): string {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

const wd = (d: string) => { const [y, m, dd] = d.split("-").map(Number); const w = new Date(Date.UTC(y, m - 1, dd)).getUTCDay(); return w === 0 ? 7 : w; };

/** Gesetzliche Feiertage eines Jahres im Bundesland. Teilfeiertage nur in einzelnen Gemeinden (z. B. Mariä Himmelfahrt in Bayern, Augsburger Friedensfest) fehlen bewusst. */
export function holidaysOf(year: number, state: string): { date: string; name: string }[] {
  const e = easter(year), y = String(year);
  const out: { date: string; name: string }[] = [
    { date: `${y}-01-01`, name: "Neujahr" },
    { date: addDays(e, -2), name: "Karfreitag" },
    { date: addDays(e, 1), name: "Ostermontag" },
    { date: `${y}-05-01`, name: "Tag der Arbeit" },
    { date: addDays(e, 39), name: "Christi Himmelfahrt" },
    { date: addDays(e, 50), name: "Pfingstmontag" },
    { date: `${y}-10-03`, name: "Tag der Deutschen Einheit" },
    { date: `${y}-12-25`, name: "1. Weihnachtstag" },
    { date: `${y}-12-26`, name: "2. Weihnachtstag" },
  ];
  const add = (date: string, name: string, states: string[], from = 0) => { if (states.includes(state) && year >= from) out.push({ date, name }); };
  add(`${y}-01-06`, "Heilige Drei Könige", ["BW", "BY", "ST"]);
  add(`${y}-03-08`, "Internationaler Frauentag", ["BE"], 2019);
  add(`${y}-03-08`, "Internationaler Frauentag", ["MV"], 2023);
  add(e, "Ostersonntag", ["BB"]);
  add(addDays(e, 49), "Pfingstsonntag", ["BB"]);
  add(addDays(e, 60), "Fronleichnam", ["BW", "BY", "HE", "NW", "RP", "SL"]);
  add(`${y}-08-15`, "Mariä Himmelfahrt", ["SL"]);
  add(`${y}-09-20`, "Weltkindertag", ["TH"], 2019);
  add(`${y}-10-31`, "Reformationstag", ["BB", "MV", "SN", "ST", "TH"]);
  add(`${y}-10-31`, "Reformationstag", ["HB", "HH", "NI", "SH"], 2018);
  add(`${y}-11-01`, "Allerheiligen", ["BW", "BY", "NW", "RP", "SL"]);
  if (state === "SN") { // Buß- und Bettag: Mittwoch vor dem 23. November
    let d = `${y}-11-22`;
    while (wd(d) !== 3) d = addDays(d, -1);
    out.push({ date: d, name: "Buß- und Bettag" });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** Feiertage zwischen zwei Tagen (einschließlich). */
export function holidaysBetween(from: string, to: string, state: string): { date: string; name: string }[] {
  const out: { date: string; name: string }[] = [];
  for (let y = Number(from.slice(0, 4)); y <= Number(to.slice(0, 4)); y++)
    for (const h of holidaysOf(y, isState(state) ? state : DEFAULT_STATE)) if (h.date >= from && h.date <= to) out.push(h);
  return out;
}
