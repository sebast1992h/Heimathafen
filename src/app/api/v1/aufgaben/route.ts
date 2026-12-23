import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { choreCompletions, chores, families, users } from "@/db/schema";
import { parseApiTask } from "@/lib/api-task-core";
import { familyForToken } from "@/lib/api-token";
import { getAbsences } from "@/lib/pets";
import { applyAssignees } from "@/lib/pet-core";
import { choreActiveOn } from "@/lib/rules";
import { nowIn } from "@/lib/dates";
import { rollOverChores } from "@/lib/overdue";

export const dynamic = "force-dynamic";

const reply = (status: number, body: object) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

/** Legt eine einmalige Aufgabe für heute an, außer sie ist heute schon offen. Anmeldung nur per Zugangsschlüssel. */
export async function POST(req: Request) {
  const familyId = familyForToken(req.headers.get("authorization"));
  if (familyId === null) return reply(401, { fehler: "Zugangsschlüssel fehlt oder ist ungültig." });

  const raw = await req.text();
  if (raw.length > 4000) return reply(413, { fehler: "Die Anfrage ist zu groß." });
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return reply(400, { fehler: "Die Anfrage ist kein gültiges JSON." }); }
  const parsed = parseApiTask(body);
  if ("error" in parsed) return reply(400, { fehler: parsed.error });
  const { person, ...task } = parsed.task;

  const db = getDb();
  const family = db.select().from(families).where(eq(families.id, familyId)).get();
  if (!family) return reply(401, { fehler: "Zugangsschlüssel ist ungültig." });

  let assigneeId: number | null = null;
  if (person) {
    const people = db.select().from(users).where(eq(users.familyId, familyId)).all().filter((u) => u.active);
    const match = people.find((u) => u.name.toLocaleLowerCase("de-DE") === person.toLocaleLowerCase("de-DE"));
    if (!match) return reply(400, { fehler: `Person „${person}“ gibt es nicht. Vorhanden: ${people.map((u) => u.name).join(", ")}.` });
    assigneeId = match.id;
  }

  const today = nowIn(family.timezone).date;
  rollOverChores(familyId, today);
  // Ab hier ohne await: Prüfen und Anlegen können sich bei gleichzeitigen Aufrufen nicht überholen.
  const sameTitle = applyAssignees(
    db.select().from(chores).where(and(eq(chores.familyId, familyId), eq(chores.active, true))).all()
      .filter((c) => !c.backlog && c.title.toLocaleLowerCase("de-DE") === task.title.toLocaleLowerCase("de-DE") && choreActiveOn(c, today)),
    today, getAbsences(familyId),
  ).filter((c) => !assigneeId || c.assigneeId === assigneeId);
  const open = sameTitle.find((c) => !db.select().from(choreCompletions).where(and(eq(choreCompletions.choreId, c.id), eq(choreCompletions.date, today))).get());
  if (open) return reply(200, { angelegt: false, id: open.id, hinweis: "Diese Aufgabe ist heute schon offen." });

  const row = db.insert(chores).values({ ...task, assigneeId, familyId, days: "", startsOn: today, onceDate: today }).returning({ id: chores.id }).get();
  return reply(201, { angelegt: true, id: row.id });
}
