"use server";

import { audited } from "@/lib/audit";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { chores, expeditions } from "@/db/schema";
import { getContext } from "@/lib/auth";
import { isColorKey } from "@/lib/colors";
import { isDate } from "@/lib/dates";
import { getExpedition } from "@/lib/expeditions";
import type { Result } from "@/lib/types";

const ok = { ok: true } as const;
const fail = (error: string) => ({ error });
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const refresh = () => revalidatePath("/", "layout");

async function needEdit() {
  const ctx = await getContext();
  if (!ctx) redirect("/login");
  return ctx.canEdit ? ctx : null;
}
const LOCKED = fail("Zum Bearbeiten bitte erst entsperren (Schloss oben rechts).");

export const saveExpedition = audited("saveExpedition", async (fd: FormData): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const title = str(fd, "title").slice(0, 80);
  if (!title) return fail("Bitte einen Namen eingeben.");
  const color = str(fd, "colorKey");
  const due = str(fd, "dueOn");
  const values = { title, emoji: str(fd, "emoji").slice(0, 8) || null, colorKey: isColorKey(color) ? color : "sky", note: str(fd, "note").slice(0, 600) || null, dueOn: isDate(due) ? due : null };
  const id = Number(fd.get("id")) || 0;
  if (id) {
    if (!getExpedition(ctx.family.id, id)) return fail("Nicht gefunden.");
    getDb().update(expeditions).set(values).where(eq(expeditions.id, id)).run();
  } else getDb().insert(expeditions).values({ ...values, familyId: ctx.family.id }).run();
  refresh();
  return ok;
});

export const archiveExpedition = audited("archiveExpedition", async (id: number, archived: boolean): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  if (!getExpedition(ctx.family.id, id)) return fail("Nicht gefunden.");
  getDb().update(expeditions).set({ active: !archived }).where(eq(expeditions.id, id)).run();
  refresh();
  return ok;
});

/** Löschen: die Aufgaben bleiben erhalten und gehören danach zu keiner Expedition mehr. */
export const deleteExpedition = audited("deleteExpedition", async (id: number): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  if (!getExpedition(ctx.family.id, id)) return fail("Nicht gefunden.");
  getDb().transaction((tx) => {
    tx.update(chores).set({ expeditionId: null }).where(and(eq(chores.expeditionId, id), eq(chores.familyId, ctx.family.id))).run();
    tx.delete(expeditions).where(eq(expeditions.id, id)).run();
  });
  refresh();
  return ok;
});
