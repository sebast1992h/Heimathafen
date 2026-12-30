"use server";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { eventRules, type RuleTask } from "@/db/schema";
import { audited } from "@/lib/audit";
import { getContext } from "@/lib/auth";
import { isColorKey } from "@/lib/colors";
import { addDays, nowIn } from "@/lib/dates";
import { LOCKED } from "@/lib/locked";
import { dropPackTasks, syncPackTasks } from "@/lib/pack-tasks";
import { splitKeywords } from "@/lib/rule-core";

function parseTasks(json: string, knownId: (v: unknown) => number | null): RuleTask[] | null {
  let list: Partial<RuleTask>[];
  try { list = JSON.parse(json || "[]"); } catch { return null; }
  if (!Array.isArray(list)) return null;
  const int = (v: unknown, max: number) => Math.min(max, Math.max(0, Math.round(Number(v)) || 0));
  const out = list.slice(0, 8).map((t, i) => ({
    // neue Aufgaben bekommen eine Nummer, die es noch nie gab
    id: typeof t.id === "number" ? int(t.id, 2e9) : Math.floor(Date.now() / 1000) + i,
    title: String(t.title ?? "").trim().slice(0, 100), after: t.after === true, days: int(t.days, 14),
    time: t.time === "morning" || t.time === "day" ? t.time : ("evening" as const),
    assigneeId: knownId(t.assigneeId), points: int(t.points, 100), approval: t.approval === true,
  }));
  return out.every((t) => t.title) ? out : null;
}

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
  const color = str(fd, "colorKey");
  const knownId = (v: unknown) => ctx.people.find((p) => p.id === Number(v))?.id ?? null;
  const tasks = parseTasks(str(fd, "tasks", 20000), knownId);
  if (!tasks) return { error: "Jede Aufgabe braucht einen Namen." };
  const remind = str(fd, "remindMin"), who = str(fd, "remindWho");
  const values = {
    keywords, emoji: str(fd, "emoji", 8) || null, colorKey: isColorKey(color) ? color : null, hint: str(fd, "hint", 60) || null, personId: person("personId"),
    hideEvent: fd.get("hideEvent") === "on", partial: fd.get("partial") === "on", noSchool: fd.get("noSchool") === "on",
    onlyPersons: fd.getAll("only").map(knownId).filter(Boolean).join(","),
    remindMin: remind === "" ? null : num(fd, "remindMin", 1440), remindWho: who === "parents" || knownId(who) ? who : "event",
    tasks,
  };
  if (!values.emoji && !values.colorKey && !values.hint && !tasks.length && !values.hideEvent && !values.noSchool && values.remindMin === null) return { error: "Die Regel macht noch nichts. Wähle zum Beispiel ein Symbol oder eine Aufgabe." };
  const db = getDb();
  if (id) {
    db.update(eventRules).set(values).where(and(eq(eventRules.id, id), eq(eventRules.familyId, ctx.family.id))).run();
    dropPackTasks(ctx.family.id, id, addDays(nowIn(ctx.tz).date, -1)); // Offenes wird mit den neuen Angaben neu angelegt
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
