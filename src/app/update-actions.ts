"use server";

import { revalidatePath } from "next/cache";
import { audited } from "@/lib/audit";
import { getContext } from "@/lib/auth";
import { setSetting } from "@/lib/settings";
import { checkForUpdate, updateInfo } from "@/lib/update-check";
import type { Result } from "@/lib/types";

const LOCKED = { error: "Zum Bearbeiten bitte erst entsperren (Schloss oben rechts)." };
async function need() {
  const ctx = await getContext();
  return ctx && ctx.canEdit && ctx.user.role !== "child" ? ctx : null;
}

export const saveUpdateCheck = audited("saveUpdateCheck", async (on: boolean): Promise<Result> => {
  if (!(await need())) return LOCKED;
  setSetting("update_check", on ? "1" : "0");
  if (on) await checkForUpdate(true);
  revalidatePath("/", "layout");
  return { ok: true };
});

export const checkUpdateNow = audited("checkUpdateNow", async (): Promise<Result> => {
  if (!(await need())) return LOCKED;
  await checkForUpdate(true);
  revalidatePath("/", "layout");
  return updateInfo().failed ? { error: "GitHub ist gerade nicht erreichbar." } : { ok: true };
});
