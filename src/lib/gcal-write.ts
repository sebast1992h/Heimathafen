// Bereitet Termine für das Schreiben nach Google vor. Reine Logik ohne Netzwerk.
import { addDays } from "./dates";

/** Namen vor dem Titel wie im Familienkalender üblich: "Papa: Einkaufen", "Mama und Papa: Elternabend". */
export function composeTitle(title: string, names: string[], mode: "family" | "person"): string {
  const t = title.trim();
  if (mode === "person" || names.length === 0) return t;
  const who = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} und ${names[names.length - 1]}`;
  return `${who}: ${t}`;
}

export type EventInput = {
  title: string; date: string; endDate?: string | null; startTime?: string | null; endTime?: string | null;
  allDay: boolean; repeat: string; location?: string | null;
};

const RRULE: Record<string, string> = { daily: "DAILY", weekly: "WEEKLY", monthly: "MONTHLY", yearly: "YEARLY" };

/** Google erwartet bei ganztägigen Terminen ein exklusives Enddatum. Bei Änderungen einzelner Vorkommen gibt es keine Wiederholung. */
export function buildGoogleEvent(e: EventInput, tz: string, opts: { patch?: boolean } = {}): Record<string, unknown> {
  const body: Record<string, unknown> = { summary: e.title };
  if (e.allDay) {
    body.start = { date: e.date };
    body.end = { date: addDays(e.endDate || e.date, 1) };
  } else {
    body.start = { dateTime: `${e.date}T${e.startTime}:00`, timeZone: tz };
    body.end = { dateTime: `${e.endDate || e.date}T${e.endTime}:00`, timeZone: tz };
  }
  if (e.location) body.location = e.location;
  else if (opts.patch) body.location = "";
  if (!opts.patch && RRULE[e.repeat]) body.recurrence = [`RRULE:FREQ=${RRULE[e.repeat]}`];
  return body;
}
