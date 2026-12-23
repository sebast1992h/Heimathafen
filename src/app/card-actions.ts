"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { cardMembers, cardPauses, chores, redemptions, rewards, treasureCards } from "@/db/schema";
import { audited } from "@/lib/audit";
import { getContext } from "@/lib/auth";
import { eligible } from "@/lib/card-core";
import { settleCards, visibleVouchers } from "@/lib/cards";
import { tellParents } from "@/lib/chore-done";
import { addDays, isDate, nowIn } from "@/lib/dates";
import type { Result } from "@/lib/types";

const ok = { ok: true } as const;
const fail = (error: string) => ({ error });
const LOCKED = fail("Zum Bearbeiten bitte erst entsperren (Schloss oben rechts).");
const refresh = () => revalidatePath("/", "layout");

async function needLogin() {
  const ctx = await getContext();
  if (!ctx) redirect("/login");
  return ctx;
}
const own = (familyId: number, id: number) =>
  getDb().select().from(treasureCards).where(and(eq(treasureCards.id, id), eq(treasureCards.familyId, familyId), eq(treasureCards.active, true))).get();

export const saveCard = audited("saveCard", async (fd: FormData): Promise<Result> => {
  const ctx = await needLogin();
  if (!ctx.canEdit) return LOCKED;
  const db = getDb();
  const id = Number(fd.get("id")) || 0;
  if (id && !own(ctx.family.id, id)) return fail("Diese Karte gibt es nicht mehr.");
  const title = String(fd.get("title") ?? "").trim();
  if (!title) return fail("Bitte einen Namen eingeben.");
  const days = Number(fd.get("days"));
  if (!Number.isInteger(days) || days < 2 || days > 365) return fail("Die Karte braucht 2 bis 365 Tage.");
  const startsOn = String(fd.get("startsOn") ?? "");
  if (!isDate(startsOn) || startsOn < addDays(nowIn(ctx.tz).date, -365)) return fail("Bitte ein Startdatum wählen, höchstens ein Jahr zurück.");
  const bonus = Math.round(Number(fd.get("bonus")) || 0);
  if (bonus < 0 || bonus > 100000) return fail("Die Bonuspunkte passen nicht.");
  const rewardId = Number(fd.get("rewardId")) || null;
  if (rewardId && !db.select().from(rewards).where(and(eq(rewards.id, rewardId), eq(rewards.familyId, ctx.family.id), eq(rewards.active, true))).get())
    return fail("Diesen Schatz gibt es nicht mehr.");
  if (!rewardId && !bonus) return fail("Bitte einen Schatz oder Bonuspunkte als Belohnung wählen.");

  const all = db.select().from(chores).where(eq(chores.familyId, ctx.family.id)).all();
  const members: { userId: number; choreIds: string }[] = [];
  for (const p of ctx.people) {
    if (!fd.get(`p_${p.id}`)) continue;
    const picked = [...new Set(fd.getAll(`c_${p.id}`).map(Number))].filter((c) => all.some((x) => x.id === c && eligible(x, p.id)));
    if (!picked.length) return fail(`Bitte für ${p.name} mindestens eine Aufgabe wählen.`);
    members.push({ userId: p.id, choreIds: picked.join(",") });
  }
  if (!members.length) return fail("Bitte wählen, wer mitmacht.");
  const mode = fd.get("mode") === "team" ? "team" as const : "each" as const;
  const values = { title, emoji: String(fd.get("emoji") ?? "").trim() || null, mode, days, startsOn, bonus, rewardId, repeats: fd.get("repeats") === "on" };

  const cardId = db.transaction((tx) => {
    const card = id
      ? tx.update(treasureCards).set(values).where(eq(treasureCards.id, id)).returning().get()
      : tx.insert(treasureCards).values({ ...values, familyId: ctx.family.id }).returning().get();
    tx.delete(cardMembers).where(eq(cardMembers.cardId, card.id)).run();
    for (const m of members) tx.insert(cardMembers).values({ ...m, cardId: card.id }).run();
    return card.id;
  });
  await settleCards(ctx.family.id, cardId);
  refresh();
  return ok;
});

export const deleteCard = audited("deleteCard", async (id: number): Promise<Result> => {
  const ctx = await needLogin();
  if (!ctx.canEdit) return LOCKED;
  if (!own(ctx.family.id, id)) return fail("Diese Karte gibt es nicht mehr.");
  getDb().update(treasureCards).set({ active: false }).where(eq(treasureCards.id, id)).run();
  refresh();
  return ok;
});

export const pauseCard = audited("pauseCard", async (id: number, on: boolean): Promise<Result> => {
  const ctx = await needLogin();
  if (!ctx.canEdit) return LOCKED;
  if (!own(ctx.family.id, id)) return fail("Diese Karte gibt es nicht mehr.");
  const db = getDb(), today = nowIn(ctx.tz).date;
  const open = db.select().from(cardPauses).where(and(eq(cardPauses.cardId, id), isNull(cardPauses.toDate))).get();
  if (on && !open) db.insert(cardPauses).values({ cardId: id, fromDate: today }).run();
  // Auch der Tag des Weitermachens schadet noch nicht: er endet ja erst um Mitternacht
  if (!on && open) db.update(cardPauses).set({ toDate: today }).where(eq(cardPauses.id, open.id)).run();
  await settleCards(ctx.family.id, id);
  refresh();
  return ok;
});

/** Gewonnenen Gutschein einlösen: ab da läuft es wie jede Schatz-Anfrage. */
export const redeemVoucher = audited("redeemVoucher", async (redemptionId: number): Promise<Result> => {
  const ctx = await needLogin();
  const db = getDb();
  // Nur Gutscheine, die man selbst sehen darf
  const mine = visibleVouchers(ctx).some((v) => v.id === redemptionId);
  const r = mine ? db.select().from(redemptions).where(and(eq(redemptions.id, redemptionId), eq(redemptions.status, "voucher"))).get() : undefined;
  if (!r) return fail("Diesen Gutschein gibt es nicht mehr.");
  db.update(redemptions).set({ status: "requested" }).where(eq(redemptions.id, r.id)).run();
  const reward = db.select().from(rewards).where(eq(rewards.id, r.rewardId)).get();
  const who = ctx.people.find((p) => p.id === r.userId)?.name ?? "Jemand";
  await tellParents(ctx, `redemption:${r.id}`, "Gutschein einlösen", `${who} möchte ${`${reward?.emoji ?? ""} ${reward?.title ?? "den Schatz"}`.trim()} einlösen (Gutschein)`, "/schaetze");
  refresh();
  return ok;
});
