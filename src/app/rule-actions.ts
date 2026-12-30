"use server";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { eventRules } from "@/db/schema";
import { audited } from "@/lib/audit";
import { getContext } from "@/lib/auth";
import { isColorKey } from "@/lib/colors";
import { nowIn } from "@/lib/dates";
import { LOCKED } from "@/lib/locked";
import { dropPackTasks, syncPackTasks } from "@/lib/pack-tasks";
import { splitKeywords } from "@/lib/rule-core";

type Result = { ok: true } | { error: string };
const str = (fd: FormData, k: string, max = 100) => String(fd.get(k) ?? "").trim().slice(0, max);
const num = (fd: FormData, k: string, max: number) => Math.min(max, Math.max(0, Math.round(Number(fd.get(k)) || 0)));

async function needEdit() {
  const ctx = await getContext();
  if (!ctx) redirect("/login");
  return ctx.canEdit ? ctx : null;
}

export const saveRule = audited("saveRule", async (fd: FormData): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  const id = Number(fd.get("id")) || null;
  const person = (k: string) => ctx.people.find((p) => p.id === Number(fd.get(k)))?.id ?? null;
  const keywords = splitKeywords(str(fd, "keywords", 200)).join(", ");
  if (!keywords) return { error: "Bitte mindestens ein Stichwort eingeben." };
  const color = str(fd, "colorKey"), time = str(fd, "packTime");
  const values = {
    keywords, emoji: str(fd, "emoji", 8) || null, colorKey: isColorKey(color) ? color : null, hint: str(fd, "hint", 60) || null, personId: person("personId"),
    packTitle: str(fd, "packTitle") || null, packDaysBefore: num(fd, "packDaysBefore", 14),
    packTime: (time === "morning" || time === "day" ? time : "evening") as "morning" | "day" | "evening",
    packAssigneeId: person("packAssigneeId"), packPoints: num(fd, "packPoints", 100), packApproval: fd.get("packApproval") === "on",
    hideEvent: fd.get("hideEvent") === "on",
  };
  if (!values.emoji && !values.colorKey && !values.hint && !values.packTitle && !values.hideEvent) return { error: "Wähle mindestens eines: Symbol, Hervorhebung, Tageshinweis, Pack-Aufgabe oder Ausblenden." };
  const db = getDb();
  if (id) {
    db.update(eventRules).set(values).where(and(eq(eventRules.id, id), eq(eventRules.familyId, ctx.family.id))).run();
    dropPackTasks(ctx.family.id, id); // Offenes wird mit den neuen Angaben neu angelegt
  } else db.insert(eventRules).values({ familyId: ctx.family.id, ...values }).run();
  syncPackTasks(ctx.family.id, nowIn(ctx.tz).date);
  revalidatePath("/", "layout");
  return { ok: true };
});

export const deleteRule = audited("deleteRule", async (id: number): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  dropPackTasks(ctx.family.id, id);
  getDb().delete(eventRules).where(and(eq(eventRules.id, id), eq(eventRules.familyId, ctx.family.id))).run();
  revalidatePath("/", "layout");
  return { ok: true };
});
