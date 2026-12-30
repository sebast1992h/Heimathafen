/** Schatzkarten aus der Datenbank: Stand berechnen und gewonnene Belohnungen ausgeben. */
import { and, asc, eq, inArray, gte } from "drizzle-orm";
import { getDb } from "@/db";
import { cardMembers, cardPauses, cardWins, choreCompletions, choreSkips, chores, families, pointLedger, redemptions, rewards, treasureCards, users } from "@/db/schema";
import { addDays, nowIn } from "./dates";
import { dayState, eligible, parseIds, progress, type DayState, type Done, type Member } from "./card-core";
import { getAbsences } from "./pets";
import { withHistory } from "./turns";
import { notify } from "./push";

export type CardRow = typeof treasureCards.$inferSelect;
/** Eine Bahn: bei „jeder für sich“ eine je Person, im Team eine gemeinsame. */
export type Track = {
  owner: number; // 0 = Team
  userIds: number[];
  streak: number;
  waiting: number;
  today: DayState;
  wins: (typeof cardWins.$inferSelect)[];
  finished: boolean;
  broken: boolean; // eine Aufgabe wurde gelöscht oder passt nicht mehr
};
export type CardState = { card: CardRow; paused: boolean; members: Member[]; tracks: Track[] };

/** Ausgelassene Aufgaben ab diesem Tag als „Aufgabe:Tag“. */
const skipsFrom = (from: string) => new Set(getDb().select().from(choreSkips).where(gte(choreSkips.date, from)).all().map((s) => `${s.choreId}:${s.date}`));

const today = (familyId: number) => nowIn(getDb().select().from(families).where(eq(families.id, familyId)).get()!.timezone).date;

export function cardStates(familyId: number, cardId?: number): CardState[] {
  const db = getDb();
  const cards = db.select().from(treasureCards)
    .where(and(eq(treasureCards.familyId, familyId), eq(treasureCards.active, true), ...(cardId ? [eq(treasureCards.id, cardId)] : [])))
    .orderBy(asc(treasureCards.id)).all();
  if (!cards.length) return [];
  const now = today(familyId);
  const ids = cards.map((c) => c.id);
  const allMembers = db.select().from(cardMembers).where(inArray(cardMembers.cardId, ids)).orderBy(asc(cardMembers.id)).all();
  const allPauses = db.select().from(cardPauses).where(inArray(cardPauses.cardId, ids)).all();
  const allWins = db.select().from(cardWins).where(inArray(cardWins.cardId, ids)).orderBy(asc(cardWins.wonOn)).all();
  const active = new Set(db.select().from(users).where(and(eq(users.familyId, familyId), eq(users.active, true))).all().map((u) => u.id));
  const choreMap = new Map(withHistory(db.select().from(chores).where(eq(chores.familyId, familyId)).all()).map((c) => [c.id, c]));
  const first = cards.reduce((a, c) => (c.startsOn < a ? c.startsOn : a), now);
  const done = new Map<string, Done>(db.select().from(choreCompletions).where(gte(choreCompletions.date, first)).all()
    .map((d) => [`${d.choreId}:${d.date}`, { choreId: d.choreId, date: d.date, userId: d.pointsUserId ?? d.doneBy, status: d.status }]));
  const absences = getAbsences(familyId), skipped = skipsFrom(first);

  return cards.map((card) => {
    const members = allMembers.filter((m) => m.cardId === card.id && active.has(m.userId)).map((m) => ({ userId: m.userId, choreIds: parseIds(m.choreIds) }));
    const pauses = allPauses.filter((p) => p.cardId === card.id);
    const team = card.mode === "team";
    const groups = team ? (members.length ? [{ owner: 0, members }] : []) : members.map((m) => ({ owner: m.userId, members: [m] }));
    const tracks = groups.map(({ owner, members: ms }): Track => {
      const wins = allWins.filter((w) => w.cardId === card.id && w.userId === owner);
      const broken = ms.some((m) => !m.choreIds.length || m.choreIds.some((id) => { const c = choreMap.get(id); return !c || !eligible(c, m.userId); }));
      const finished = !card.repeats && wins.length > 0;
      // Gewonnen bleibt gewonnen: gezählt wird erst wieder ab dem Tag nach dem letzten Gewinn
      const last = wins.at(-1)?.wonOn;
      const from = last && last >= card.startsOn ? addDays(last, 1) : card.startsOn;
      const p = broken || finished ? { streak: 0, waiting: 0 } : progress({
        from, today: now, days: card.days, repeats: false, pauses, state: (d) => dayState(d, ms, choreMap, done, absences, team, skipped),
      });
      return { owner, userIds: ms.map((m) => m.userId), streak: p.streak, waiting: p.waiting, today: dayState(now, ms, choreMap, done, absences, team, skipped), wins, finished, broken };
    });
    // Anzeige: läuft gerade eine Pause? Der Tag des Weitermachens ist zwar noch geschützt, die Karte läuft aber wieder.
    return { card, paused: pauses.some((p) => p.toDate === null), members, tracks };
  });
}

export type Win = { card: CardRow; userIds: number[] };

/** Gibt fällige Belohnungen aus. Mehrfaches Aufrufen gibt nichts doppelt. */
export async function settleCards(familyId: number, cardId?: number): Promise<Win[]> {
  const db = getDb();
  const now = today(familyId);
  const won: Win[] = [];
  const messages: Parameters<typeof notify>[0] = [];
  // Rückwirkend gestartete Karten mit Wiederholung können mehrmals voll sein
  for (let round = 0; round < 50; round++) {
    let any = false;
    for (const { card, members, tracks } of cardStates(familyId, cardId)) {
      const pauses = db.select().from(cardPauses).where(eq(cardPauses.cardId, card.id)).all();
      for (const t of tracks) {
        if (t.broken || t.finished) continue;
        const wonOn = firstWin(familyId, card, members.filter((m) => t.userIds.includes(m.userId)), t.wins.at(-1)?.wonOn, pauses, now);
        if (!wonOn) continue;
        const reward = card.rewardId ? db.select().from(rewards).where(eq(rewards.id, card.rewardId)).get() : undefined;
        const inserted = db.transaction((tx) => {
          const w = tx.insert(cardWins).values({ cardId: card.id, userId: t.owner, wonOn }).onConflictDoNothing().returning().get();
          if (!w) return false;
          if (reward) {
            const r = tx.insert(redemptions).values({ rewardId: reward.id, userId: t.userIds[0], cost: 0, status: "voucher" }).returning().get();
            tx.update(cardWins).set({ redemptionId: r.id }).where(eq(cardWins.id, w.id)).run();
          }
          if (card.bonus > 0)
            for (const userId of t.userIds)
              tx.insert(pointLedger).values({ userId, delta: card.bonus, reason: `Schatzkarte: ${card.title}`, refType: "card", refId: w.id }).run();
          return true;
        });
        if (!inserted) continue;
        any = true;
        won.push({ card, userIds: t.userIds });
        const people = db.select().from(users).where(and(eq(users.familyId, familyId), eq(users.active, true))).all();
        const names = t.userIds.map((id) => people.find((p) => p.id === id)?.name).filter(Boolean).join(", ");
        const prize = [reward ? `${reward.emoji ?? ""} ${reward.title}`.trim() : "", card.bonus ? `+${card.bonus} Punkte` : ""].filter(Boolean).join(" und ");
        for (const p of people.filter((p) => p.email && (t.userIds.includes(p.id) || (p.role !== "child" && p.remApprovals))))
          messages.push({
            familyId, userId: p.id, kind: "card", title: "Schatz gefunden 🎉",
            body: `${names}: ${`${card.emoji ?? ""} ${card.title}`.trim()} geschafft${prize ? ` · ${prize}` : ""}`,
            url: "/schaetze", dedupeKey: `card:${card.id}:${t.owner}:${wonOn}`,
          });
      }
    }
    if (!any) break;
  }
  await notify(messages);
  return won;
}

/** Erster Tag nach dem letzten Gewinn, an dem die Karte voll ist. */
function firstWin(familyId: number, card: CardRow, members: Member[], last: string | undefined, pauses: { fromDate: string; toDate: string | null }[], now: string): string | undefined {
  const db = getDb();
  const from = last && last >= card.startsOn ? addDays(last, 1) : card.startsOn;
  const choreMap = new Map(withHistory(db.select().from(chores).where(eq(chores.familyId, familyId)).all()).map((c) => [c.id, c]));
  const done = new Map<string, Done>(db.select().from(choreCompletions).where(gte(choreCompletions.date, from)).all()
    .map((d) => [`${d.choreId}:${d.date}`, { choreId: d.choreId, date: d.date, userId: d.pointsUserId ?? d.doneBy, status: d.status }]));
  const absences = getAbsences(familyId), skipped = skipsFrom(from);
  return progress({ from, today: now, days: card.days, repeats: false, pauses, state: (d) => dayState(d, members, choreMap, done, absences, card.mode === "team", skipped) }).wonOn[0];
}

/** Rückmeldung beim Abhaken: auf welchem Feld steht die Karte jetzt? */
export function cardNote(familyId: number, choreId: number, userId: number | null): string | undefined {
  for (const s of cardStates(familyId))
    for (const t of s.tracks) {
      const mine = s.members.find((m) => t.userIds.includes(m.userId) && m.choreIds.includes(choreId) && (userId === null || m.userId === userId));
      if (!mine || t.broken || t.finished || s.card.startsOn > today(familyId)) continue;
      if (t.today === "done") return `🗺️ ${s.card.title}: Feld ${t.streak} von ${s.card.days}`;
      if (t.today === "open") return `🗺️ ${s.card.title}: für heute fehlt noch etwas`;
    }
}

type Viewer = { family: { id: number }; canEdit: boolean; isDisplay: boolean; filterId: number | null; user: { id: number; role: string } };
/** null = alle, -1 = niemand */
const viewerOf = (ctx: Viewer) => (ctx.canEdit ? ctx.filterId : ctx.isDisplay ? ctx.filterId ?? -1 : ctx.user.id);

export type Voucher = { id: number; userIds: number[]; reward: string; card: string };
/** Offene Gutscheine, auch von inzwischen gelöschten Karten: gewonnen bleibt gewonnen. */
export function visibleVouchers(ctx: Viewer): Voucher[] {
  const db = getDb(), only = viewerOf(ctx);
  const rows = db.select({ id: redemptions.id, userId: redemptions.userId, owner: cardWins.userId, cardId: treasureCards.id, card: treasureCards.title, title: rewards.title, emoji: rewards.emoji })
    .from(cardWins)
    .innerJoin(redemptions, eq(cardWins.redemptionId, redemptions.id))
    .innerJoin(treasureCards, eq(cardWins.cardId, treasureCards.id))
    .innerJoin(rewards, eq(redemptions.rewardId, rewards.id))
    .where(and(eq(treasureCards.familyId, ctx.family.id), eq(redemptions.status, "voucher"))).all();
  return rows
    .map((r) => ({
      id: r.id, card: r.card, reward: `${r.emoji ?? ""} ${r.title}`.trim(),
      userIds: r.owner === 0 ? db.select().from(cardMembers).where(eq(cardMembers.cardId, r.cardId)).all().map((m) => m.userId) : [r.userId],
    }))
    .filter((v) => only === null || v.userIds.includes(only));
}

/** Wer darf welche Bahn sehen? Eltern alle, Kinder nur die eigene, am gesperrten Display die angetippte Person. */
export function visibleStates(ctx: Viewer): CardState[] {
  const only = viewerOf(ctx);
  return cardStates(ctx.family.id)
    .map((s) => ({ ...s, tracks: only === null ? s.tracks : s.tracks.filter((t) => t.userIds.includes(only)) }))
    .filter((s) => s.tracks.length > 0 || (ctx.canEdit && only === null));
}
