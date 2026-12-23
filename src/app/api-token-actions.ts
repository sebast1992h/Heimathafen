"use server";
import { audited } from "@/lib/audit";
import { revalidatePath } from "next/cache";
import { getContext } from "@/lib/auth";
import { createApiToken, revokeApiToken } from "@/lib/api-token";

const LOCKED = { error: "Das geht nur für Eltern (am Wanddisplay vorher entsperren)." };

export const newApiToken = audited("newApiToken", async (): Promise<{ token: string } | { error: string }> => {
  const ctx = await getContext();
  if (!ctx?.canEdit) return LOCKED;
  const token = createApiToken(ctx.family.id);
  revalidatePath("/verwaltung");
  return { token };
});

export const removeApiToken = audited("removeApiToken", async (): Promise<{ ok: true } | { error: string }> => {
  const ctx = await getContext();
  if (!ctx?.canEdit) return LOCKED;
  revokeApiToken();
  revalidatePath("/verwaltung");
  return { ok: true };
});
