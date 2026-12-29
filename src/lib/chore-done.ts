import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { choreCompletions, petLogs, pointLedger, type Chore } from "@/db/schema";
import type { Ctx } from "./auth";
import { isKind } from "./pet-core";
import { notify } from "./push";
import { cardNote, settleCards } from "./cards";

/** Was zum Eintragen gebraucht wird; die Schnittstelle hat keine angemeldete Person. */
type Actor = Pick<Ctx, "people" | "canEdit" | "isDisplay"> & { family: { id: number }; user: { id: number } | null };

/** Meldung an alle Eltern (mit Anmeldung), die Freigaben und Anfragen sehen wollen. */
export async function tellParents(ctx: Pick<Actor, "family" | "people">, key: string, title: string, body: string, url: string) {
  const parents = ctx.people.filter((p) => p.role !== "child" && p.email && p.remApprovals);
  await notify(parents.map((p) => ({ familyId: ctx.family.id, userId: p.id, kind: key.split(":")[0], title, body, url, dedupeKey: key })));
}

/** Erledigung zurücknehmen: schon gebuchte Punkte werden gegengebucht. */
export function reopenChore(tx: Pick<ReturnType<typeof getDb>, "insert" | "delete">, c: typeof choreCompletions.$inferSelect, title: string) {
  if (c.status === "approved" && c.pointsUserId && c.points > 0)
    tx.insert(pointLedger).values({ userId: c.pointsUserId, delta: -c.points, reason: `Zurückgenommen: ${title}`, refType: "completion", refId: c.id }).run();
  tx.delete(choreCompletions).where(eq(choreCompletions.id, c.id)).run();
}

/** Aufgabe als erledigt eintragen: Freigabe oder Punkte, Tier-Protokoll, Meldung an die Eltern. Ob der Tag erlaubt ist, prüft der Aufrufer. */
export async function finishChore(ctx: Actor, chore: Chore, date: string, who: { doneBy: number | null; pointsUserId: number | null }): Promise<{ note?: string; win?: string }> {
  // Eltern auf dem eigenen Handy brauchen keine Freigabe; am Display immer, wenn die Aufgabe sie verlangt.
  const approved = !chore.needsApproval || (ctx.canEdit && !ctx.isDisplay);
  const created = getDb().transaction((tx) => {
    const c = tx.insert(choreCompletions).values({
      choreId: chore.id, date, ...who, points: chore.points, status: approved ? "approved" : "pending", approvedBy: approved ? ctx.user?.id ?? null : null,
    }).returning().get();
    if (approved && who.pointsUserId && chore.points > 0)
      tx.insert(pointLedger).values({ userId: who.pointsUserId, delta: chore.points, reason: `${chore.emoji ?? ""} ${chore.title}`.trim(), refType: "completion", refId: c.id }).run();
    if (chore.petId && chore.petKind && isKind(chore.petKind))
      tx.insert(petLogs).values({ petId: chore.petId, kind: chore.petKind, userId: who.doneBy, day: date, at: Date.now() }).run();
    return c;
  });
  if (!approved) {
    const name = ctx.people.find((p) => p.id === (created.pointsUserId ?? created.doneBy))?.name ?? "Jemand";
    await tellParents(ctx, `approval:${created.id}`, "Freigabe wartet", `${name}: ${`${chore.emoji ?? ""} ${chore.title}`.trim()}${chore.points ? ` (+${chore.points})` : ""}`, "/aufgaben");
  }
  const win = (await settleCards(ctx.family.id))[0]?.card;
  if (win) return { win: `${win.emoji ?? ""} ${win.title}`.trim() };
  return { note: cardNote(ctx.family.id, chore.id, who.pointsUserId ?? who.doneBy) };
}
