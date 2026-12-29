"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { audited } from "@/lib/audit";
import { getContext } from "@/lib/auth";
import { explain } from "@/lib/errors";
import {
  clearImmich, immichAlbums, immichConfig, immichPeople, immichPreview, immichTest, getImmichPick, saveImmichConfig, saveImmichPick, syncImmich, type ImmichChoice,
} from "@/lib/immich";
import { cleanPick, hasSource, immichUrl, type ImmichPick } from "@/lib/immich-core";
import { LOCKED } from "@/lib/locked";
import { setSetting } from "@/lib/settings";
import type { Result } from "@/lib/types";

const ok = { ok: true } as const;
const fail = (error: string) => ({ error });
const refresh = () => revalidatePath("/", "layout");
const OFF = "Immich ist nicht verbunden. Bitte zuerst unter „Verbindungen“ einrichten.";

async function needEdit() {
  const ctx = await getContext();
  if (!ctx) redirect("/login");
  return ctx.canEdit ? ctx : null;
}
const sync = () => void syncImmich().catch((e) => console.error("Immich-Abgleich fehlgeschlagen:", e));

export const saveImmichSettings = audited("saveImmichSettings", async (fd: FormData): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  if (ctx.user.role !== "admin") return fail("Das darf nur der Admin.");
  const url = immichUrl(String(fd.get("url") ?? "")), old = immichConfig();
  if (!url) return fail("Bitte die Adresse von Immich eintragen, zum Beispiel 192.168.1.20:2283.");
  const typed = String(fd.get("key") ?? "").trim();
  // Der gespeicherte Schlüssel geht nur an die Adresse, für die er eingetragen wurde
  if (!typed && old && old.url !== url) return fail("Bei einer neuen Adresse bitte auch den API-Schlüssel neu eintragen.");
  const key = typed || old?.key || "";
  if (!key) return fail("Bitte den API-Schlüssel aus Immich eintragen.");
  if (!/^[\x21-\x7e]+$/.test(key)) return fail("Der API-Schlüssel enthält unerwartete Zeichen. Bitte noch einmal kopieren.");
  try {
    saveImmichConfig({ url, key }, await immichTest({ url, key }));
  } catch (e) {
    return fail(explain(e, "Immich"));
  }
  sync();
  refresh();
  return ok;
});

export const disconnectImmich = audited("disconnectImmich", async (): Promise<Result> => {
  const ctx = await needEdit();
  if (!ctx) return LOCKED;
  if (ctx.user.role !== "admin") return fail("Das darf nur der Admin.");
  clearImmich();
  refresh();
  return ok;
});

export type Choices = { albums: ImmichChoice[]; people: ImmichChoice[]; pick: ImmichPick };
/** Alben und Personen aus Immich, dazu die gespeicherte Auswahl. */
export async function immichChoices(): Promise<Choices | { error: string }> {
  if (!(await needEdit())) return LOCKED;
  const c = immichConfig();
  if (!c) return fail(OFF);
  try {
    const [albums, people] = await Promise.all([immichAlbums(c), immichPeople(c)]);
    return { albums, people, pick: getImmichPick() };
  } catch (e) {
    return fail(explain(e, "Immich"));
  }
}

export async function previewImmichPhotos(pick: ImmichPick): Promise<{ total: number; more: boolean; thumbs: string[] } | { error: string }> {
  if (!(await needEdit())) return LOCKED;
  const c = immichConfig();
  if (!c) return fail(OFF);
  try { return await immichPreview(c, cleanPick(pick)); } catch (e) { return fail(explain(e, "Immich")); }
}

/** Speichert die Auswahl und macht Immich zur Quelle des Fotorahmens. */
export const saveImmichPhotos = audited("saveImmichPhotos", async (input: ImmichPick): Promise<Result> => {
  if (!(await needEdit())) return LOCKED;
  if (!immichConfig()) return fail(OFF);
  const pick = cleanPick(input);
  if (!hasSource(pick)) return fail("Bitte mindestens ein Album, eine Person oder die Favoriten auswählen.");
  if (pick.from && pick.to && pick.from > pick.to) return fail("Der Zeitraum endet vor seinem Beginn.");
  saveImmichPick(pick);
  setSetting("frame_source", "immich");
  sync();
  refresh();
  return ok;
});

export async function syncImmichNow(): Promise<Result> {
  if (!(await needEdit())) return LOCKED;
  if (!immichConfig()) return fail(OFF);
  sync();
  refresh();
  return ok;
}
