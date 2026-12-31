import { and, eq, gte, inArray } from "drizzle-orm";
import { getDb } from "../db";
import { redemptions, rewards, users } from "../db/schema";
import { getUpcomingBirthdays } from "./birthdays";
import { audienceOf, birthdayPeople, flagsFor, parseEffects } from "./effects-core";
import { getSetting } from "./settings";

export const getEffectSettings = () => parseEffects(getSetting("effects"));

export type Treasure = { id: number; name: string; reward: string };

/** Alles, was die Effekte im Browser brauchen. */
export function effectState(ctx: { family: { id: number }; isDisplay: boolean; user: { id: number; role: string }; tz: string; people: { id: number; name: string }[] }, today: string) {
  const db = getDb();
  const on = flagsFor(getEffectSettings(), audienceOf(ctx.isDisplay, ctx.user.role));
  const family = db.select().from(users).where(and(eq(users.familyId, ctx.family.id), eq(users.active, true))).all();
  const titles = getUpcomingBirthdays(ctx.family.id, today).filter((b) => b.today).map((b) => b.name);
  // Freigaben der letzten zwei Tage; Kinder sehen nur ihre eigenen
  const ids = ctx.people.map((p) => p.id).filter((id) => ctx.isDisplay || ctx.user.role !== "child" || id === ctx.user.id);
  const treasures: Treasure[] = !on.schatz || !ids.length ? [] : db.select({ id: redemptions.id, userId: redemptions.userId, title: rewards.title, emoji: rewards.emoji })
    .from(redemptions).innerJoin(rewards, eq(redemptions.rewardId, rewards.id))
    .where(and(eq(redemptions.status, "approved"), inArray(redemptions.userId, ids), gte(redemptions.decidedAt, Date.now() - 48 * 3_600_000)))
    .all()
    .map((r) => ({ id: r.id, name: ctx.people.find((p) => p.id === r.userId)!.name, reward: `${r.emoji ?? ""} ${r.title}`.trim() }));
  return { on, tz: ctx.tz, birthdays: on.geburtstag ? birthdayPeople(family, titles, today) : [], treasures };
}
export type FxState = ReturnType<typeof effectState>;
