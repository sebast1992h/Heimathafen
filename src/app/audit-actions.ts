"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { audited, clearAllHistory, KEEP_DAYS, pruneHistory } from "@/lib/audit";
import { changesOf } from "@/lib/audit-describe";
import { syncFiles } from "@/lib/audit-files";
import { undo } from "@/lib/audit-undo";
import { getContext } from "@/lib/auth";
import { setSetting } from "@/lib/settings";
import type { Result } from "@/lib/types";

const LOCKED = { error: "Den Verlauf sehen und ändern nur Eltern (am Wanddisplay vorher entsperren)." };
const refresh = () => revalidatePath("/", "layout");

async function parent() {
  const ctx = await getContext();
  if (!ctx) redirect("/login");
  return ctx.canEdit && ctx.user.role !== "child" ? ctx : null;
}

export async function undoActivity(id: number, force = false): Promise<Result | { warn: string }> {
  const ctx = await parent();
  if (!ctx) return LOCKED;
  const sqlite = getDb().$client;
  const token = (sqlite.prepare("select token from audit_activity where id = ? and family_id = ?").get(id, ctx.family.id) as { token: string } | undefined)?.token;
  const changes = token ? changesOf(sqlite, token) : [];
  const r = undo(sqlite, id, { familyId: ctx.family.id, userId: ctx.isDisplay ? null : ctx.user.id, source: ctx.isDisplay ? "display" : "phone" }, force);
  if (!("ok" in r)) return r;
  syncFiles(sqlite, changes);
  refresh();
  return { ok: true };
}

export const saveAuditSettings = audited("saveAuditSettings", async (fd: FormData): Promise<Result> => {
  if (!(await parent())) return LOCKED;
  const days = Number(fd.get("days"));
  if (!(KEEP_DAYS as readonly number[]).includes(days)) return { error: "Bitte eine Aufbewahrung wählen." };
  setSetting("audit_keep_days", String(days));
  pruneHistory();
  refresh();
  return { ok: true };
});

export async function clearHistory(): Promise<Result> {
  const ctx = await parent();
  if (!ctx || ctx.user.role !== "admin") return { error: "Den Verlauf leeren darf nur der Admin." };
  clearAllHistory();
  refresh();
  return { ok: true };
}
