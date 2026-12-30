import type { EventRow } from "@/db/schema";

/** Ein Eintrag im Kalender, egal ob selbst angelegt oder aus Google. */
export type CalItem = {
  key: string;
  id: number;
  readOnly: boolean;
  title: string;
  rawTitle: string | null;
  emoji: string | null;
  personIds: number[];
  date: string;
  endDate: string | null;
  startTime: string | null;
  endTime: string | null;
  allDay: boolean;
  repeat: string;
  skipDates?: string; // Tage, an denen eine Serie ausfällt ("2027-01-05,2027-01-12")
  location: string | null;
  source: string | null;
  petId?: number | null; // Termin gehört zu einem Haustier
  petName?: string; // Name des Haustiers (bei Terminen mit Tier)
  petBirthday?: boolean; // Geburtstag oder „Zuhause seit“ eines Tieres (nur Anzeige)
  colorKey?: string; // Farbe, wenn keine Person gewählt ist (Haustier)
  holiday?: boolean; // gesetzlicher Feiertag oder Schulferien (nur Anzeige)
  schoolHoliday?: boolean; // Schulferien
  row?: EventRow; // zum Bearbeiten (selbst angelegt oder ein beschreibbarer Google-Termin)
  trip?: { id: number; done: number; total: number }; // verknüpfte Packliste
  tripRef?: string; // Kennung zum Anlegen einer Packliste aus diesem Termin (fehlt bei Serien, Feiertagen usw.)
  gcal?: { sourceId: number; extId: number }; // gesetzt, wenn der Termin in Google geändert werden darf
  hidden?: boolean; // eine Terminregel nimmt ihn aus Kalender und Terminlisten
  offFor?: number[]; // eine Regel macht schulfrei: für diese Personen, leer = alle
  reminds?: { min: number; who: string; personIds: number[] }[];
  mark?: string; // Farbe der Hervorhebung aus einer Terminregel
  hints?: { emoji: string | null; text: string; personIds: number[] }[]; // Tageshinweise aus Terminregeln
};

import type { Person } from "./types";

/** Die Personen eines Eintrags (Reihenfolge wie gespeichert, unbekannte werden übersprungen). */
export const personsOf = (item: CalItem, people: Person[]): Person[] =>
  item.personIds.map((id) => people.find((p) => p.id === id)).filter((p): p is Person => !!p);
