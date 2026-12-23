import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { choreCompletions, chores, families, users } from "@/db/schema";
import { auditedApi } from "@/lib/audit";
import { readJson, reply } from "@/lib/api-request";
import { parseApiDone, pickChore } from "@/lib/api-task-core";
import { familyForToken, tokenCanCheck } from "@/lib/api-token";
import { finishChore } from "@/lib/chore-done";
import { nowIn } from "@/lib/dates";
import { rollOverChores } from "@/lib/overdue";
import { applyAssignees } from "@/lib/pet-core";
import { getAbsences } from "@/lib/pets";
import { choreActiveOn } from "@/lib/rules";

export const dynamic = "force-dynamic";

/** Meldet eine Aufgabe von heute als erledigt, wie ein Antippen durch ein Kind. Nimmt nie etwas zurück. */
export async function POST(req: Request) {
  const familyId = familyForToken(req.headers.get("authorization"));
  if (familyId === null) return reply(401, { fehler: "Zugangsschlüssel fehlt oder ist ungültig." });
  if (!tokenCanCheck()) return reply(403, { fehler: "Dieser Schlüssel darf nicht abhaken. Bitte einen neuen erzeugen." });

  const json = await readJson(req);
  if ("response" in json) return json.response;
  const parsed = parseApiDone(json.body);
  if ("error" in parsed) return reply(400, { fehler: parsed.error });
  const { title, person, timeOfDay } = parsed.done;

  const db = getDb();
  const family = db.select().from(families).where(eq(families.id, familyId)).get();
  if (!family) return reply(401, { fehler: "Zugangsschlüssel ist ungültig." });
  const people = db.select().from(users).where(eq(users.familyId, familyId)).all().filter((u) => u.active);
  let personId: number | null = null;
  if (person) {
    const match = people.find((u) => u.name.toLocaleLowerCase("de-DE") === person.toLocaleLowerCase("de-DE"));
    if (!match) return reply(400, { fehler: `Person „${person}“ gibt es nicht. Vorhanden: ${people.map((u) => u.name).join(", ")}.` });
    personId = match.id;
  }

  const today = nowIn(family.timezone).date;
  rollOverChores(familyId, today);
  // Ab hier bis zum Eintragen ohne await, damit zwei gleichzeitige Meldungen sich nicht überholen.
  const rows = applyAssignees(
    db.select().from(chores).where(and(eq(chores.familyId, familyId), eq(chores.active, true))).all()
      .filter((c) => !c.backlog && c.title.toLocaleLowerCase("de-DE") === title.toLocaleLowerCase("de-DE") && choreActiveOn(c, today)),
    today, getAbsences(familyId),
  ).map((c) => {
    const completion = db.select().from(choreCompletions).where(and(eq(choreCompletions.choreId, c.id), eq(choreCompletions.date, today))).get();
    return { ...c, completion, done: !!completion };
  });

  const picked = pickChore(rows, personId, timeOfDay);
  if ("none" in picked) return reply(404, { fehler: `Heute gibt es keine passende Aufgabe „${title}“.` });
  if ("unclear" in picked) return reply(409, { fehler: `„${title}“ gibt es heute mehrfach. Bitte „person“ oder „tageszeit“ angeben.` });
  const chore = picked.chore;
  if (chore.completion) return reply(200, { abgehakt: false, id: chore.id, wartet_auf_freigabe: chore.completion.status === "pending", hinweis: "Schon erledigt gemeldet." });
  if (chore.tripId) return reply(409, { fehler: "Diese Aufgabe erledigt sich über die Packliste." });

  await auditedApi("apiDone", familyId, () => finishChore(
    { family, people, canEdit: false, isDisplay: false, user: null }, chore, today,
    { doneBy: personId ?? chore.assigneeId, pointsUserId: chore.assigneeId ?? personId },
  ));
  return reply(200, { abgehakt: true, id: chore.id, wartet_auf_freigabe: chore.needsApproval });
}
