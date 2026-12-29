"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { noteReads, notes } from "@/db/schema";
import { audited } from "@/lib/audit";
import { getContext } from "@/lib/auth";
import { cleanNote, NOTE_DAYS, NOTE_MAX, NOTE_PER_PAIR, noteLength, onBoard, parsePhrases, recipients } from "@/lib/note-core";
import { dropNotes, getNoteSettings, openNotes } from "@/lib/notes";
import { notify } from "@/lib/push";
import { setSetting } from "@/lib/settings";
import type { Result } from "@/lib/types";

const ok = { ok: true } as const;
const fail = (error: string) => ({ error });
const refresh = () => revalidatePath("/", "layout");

async function need() {
  const ctx = await getContext();
  if (!ctx) redirect("/login");
  return ctx;
}

/** Am eigenen Gerät schreibt die angemeldete Person, am Wanddisplay wählt man sein Bild. */
export const sendNote = audited("sendNote", async (fd: FormData): Promise<Result> => {
  const ctx = await need();
  if (!getNoteSettings().on) return fail("Die Familienpost ist ausgeschaltet.");
  const from = ctx.people.find((p) => p.id === (ctx.isDisplay ? Number(fd.get("fromId")) : ctx.user.id));
  if (!from) return fail("Bitte wähle, von wem der Zettel ist.");
  const raw = String(fd.get("toId") ?? "");
  const toId = raw === "all" ? null : Number(raw);
  if (toId !== null && (toId === from.id || !ctx.people.some((p) => p.id === toId))) return fail("Bitte wähle, für wen der Zettel ist.");
  const text = cleanNote(String(fd.get("text") ?? ""));
  if (!text) return fail("Der Zettel ist noch leer.");
  if (noteLength(text) > NOTE_MAX) return fail(`Höchstens ${NOTE_MAX} Zeichen.`);
  const n = { fromId: from.id, toId };
  // Zwischen Erwachsenen erscheint der Zettel nur auf dem Handy: ohne Anmeldung könnte ihn niemand lesen
  const only = !onBoard(n, ctx.people) ? ctx.people.find((p) => p.id === toId) : undefined;
  if (only && !only.email) return fail(`${only.name} hat keine Anmeldung für das Handy und könnte den Zettel nicht lesen.`);
  if (openNotes(ctx.family.id, ctx.people).filter((x) => x.fromId === from.id && x.toId === toId).length >= NOTE_PER_PAIR)
    return fail(`Da warten schon ${NOTE_PER_PAIR} ungelesene Zettel. Erst lesen lassen, dann geht wieder einer.`);
  const id = getDb().insert(notes).values({ ...n, familyId: ctx.family.id, text }).returning().get().id;
  refresh();
  // Mitteilung ohne den Text; Eltern immer, Kinder nur mit eigener Anmeldung (ohne Gerät passiert nichts)
  const to = recipients(n, ctx.people);
  await notify(to.map((userId) => ({ familyId: ctx.family.id, userId, kind: "note", title: `✉️ Neuer Zettel von ${from.name}`, body: onBoard(n, ctx.people) ? "" : "Nur auf deinem Handy.", url: "/?post=1", dedupeKey: `note:${id}:${userId}` })))
    .catch(() => {});
  return ok;
});

export async function readNote(id: number, asId: number): Promise<Result> {
  const ctx = await need();
  const who = ctx.isDisplay ? Number(asId) : ctx.user.id;
  const n = openNotes(ctx.family.id, ctx.people).find((x) => x.id === Number(id));
  // Schon weg (abgelaufen oder gelesen) ist kein Fehler
  if (!n || !n.open.includes(who) || (ctx.isDisplay && !n.board)) return ok;
  if (n.open.length === 1) dropNotes([n.id]);
  else getDb().insert(noteReads).values({ noteId: n.id, userId: who }).onConflictDoNothing().run();
  refresh();
  return ok;
}

export const removeNote = audited("removeNote", async (id: number): Promise<Result> => {
  const ctx = await need();
  if (!ctx.canEdit) return fail("Das geht nur für Eltern.");
  if (!openNotes(ctx.family.id, ctx.people).some((x) => x.id === Number(id))) return ok;
  dropNotes([Number(id)]);
  refresh();
  return ok;
});

export const saveNoteSettings = audited("saveNoteSettings", async (fd: FormData): Promise<Result> => {
  const ctx = await need();
  if (!ctx.canEdit) return fail("Das geht nur für Eltern.");
  const days = Number(fd.get("days"));
  if (!(NOTE_DAYS as readonly number[]).includes(days)) return fail("Bitte eine Dauer wählen.");
  setSetting("notes_on", fd.get("on") === "on" ? "1" : "0");
  setSetting("notes_days", String(days));
  setSetting("notes_phrases", parsePhrases(String(fd.get("phrases") ?? "")).join("\n"));
  refresh();
  return ok;
});
