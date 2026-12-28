import { eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { noteReads, notes } from "@/db/schema";
import { DEFAULT_DAYS, expired, NOTE_DAYS, parsePhrases, toView, type NotePerson, type NoteView } from "./note-core";
import { getSetting } from "./settings";

export function getNoteSettings() {
  const days = Number(getSetting("notes_days"));
  return {
    on: getSetting("notes_on") !== "0",
    days: (NOTE_DAYS as readonly number[]).includes(days) ? days : DEFAULT_DAYS,
    phrases: parsePhrases(getSetting("notes_phrases") ?? ""),
  };
}

export function dropNotes(ids: number[]) {
  if (!ids.length) return;
  getDb().transaction((tx) => {
    tx.delete(noteReads).where(inArray(noteReads.noteId, ids)).run();
    tx.delete(notes).where(inArray(notes.id, ids)).run();
  });
}

/** Alle offenen Zettel, älteste zuerst. Abgelaufene und von allen gelesene werden dabei gelöscht. */
export function openNotes(familyId: number, people: NotePerson[], now = Date.now()): NoteView[] {
  const db = getDb(), { days } = getNoteSettings();
  const rows = db.select().from(notes).where(eq(notes.familyId, familyId)).orderBy(notes.id).all();
  if (!rows.length) return [];
  const reads = db.select().from(noteReads).where(inArray(noteReads.noteId, rows.map((r) => r.id))).all();
  const views = rows.map((r) => ({ view: toView({ ...r, readBy: reads.filter((x) => x.noteId === r.id).map((x) => x.userId) }, people), old: expired(r.createdAt, days, now) }));
  const gone = views.filter((v) => v.old || !v.view.open.length);
  dropNotes(gone.map((v) => v.view.id));
  return views.filter((v) => !gone.includes(v)).map((v) => v.view);
}
