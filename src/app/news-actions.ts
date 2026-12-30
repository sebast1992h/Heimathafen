"use server";

import { revalidatePath } from "next/cache";
import { getContext } from "@/lib/auth";
import { setSetting } from "@/lib/settings";
import { hideUpdate, markNewsSeen } from "@/lib/news-state";

/** Merkt nur für die angemeldete Person, dass sie den Hinweis kennt. */
export async function dismissNews(update?: string): Promise<{ ok: true }> {
  const ctx = await getContext();
  if (ctx && ctx.user.role !== "child") {
    if (update) hideUpdate(ctx.user.id, String(update).slice(0, 20));
    else markNewsSeen(ctx.user.id);
    revalidatePath("/", "layout");
  }
  return { ok: true };
}

export async function hideStart(): Promise<{ ok: true }> {
  const ctx = await getContext();
  if (ctx?.canEdit && ctx.user.role !== "child") {
    setSetting("start_hidden", "1");
    revalidatePath("/", "layout");
  }
  return { ok: true };
}
