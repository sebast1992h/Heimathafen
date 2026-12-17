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
  location: string | null;
  source: string | null;
  row?: EventRow; // nur bei selbst angelegten Terminen, zum Bearbeiten
};

import type { Person } from "./types";

/** Die Personen eines Eintrags (Reihenfolge wie gespeichert, unbekannte werden übersprungen). */
export const personsOf = (item: CalItem, people: Person[]): Person[] =>
  item.personIds.map((id) => people.find((p) => p.id === id)).filter((p): p is Person => !!p);
