/** Familienpost: wer sieht welchen Zettel. Ohne Datenbank, damit testbar. */
export const NOTE_MAX = 140, NOTE_PER_PAIR = 3, NOTE_DAYS = [1, 2, 3, 5, 7, 14] as const, DEFAULT_DAYS = 3, PHRASES_MAX = 12;

export type NotePerson = { id: number; role: string };
export type NoteData = { id: number; fromId: number; toId: number | null; text: string; createdAt: number; readBy: number[] };
/** `open`: wer den Zettel noch lesen muss */
export type NoteView = { id: number; fromId: number; toId: number | null; text: string; open: number[]; board: boolean };

export const noteLength = (s: string) => [...new Intl.Segmenter("de").segment(s)].length;
export const cleanNote = (s: string) => s.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
export const parsePhrases = (s: string) => [...new Set(s.split("\n").map(cleanNote).filter((l) => l && noteLength(l) <= NOTE_MAX))].slice(0, PHRASES_MAX);
export const expired = (createdAt: number, days: number, now: number) => now - createdAt >= days * 86_400_000;

export const recipients = (n: { fromId: number; toId: number | null }, people: NotePerson[]) =>
  people.filter((p) => (n.toId === null ? p.id !== n.fromId : p.id === n.toId)).map((p) => p.id);

/** Zwischen Erwachsenen bleibt ein Zettel auf dem Handy, alles andere darf aufs Board. */
export function onBoard(n: { fromId: number; toId: number | null }, people: NotePerson[]): boolean {
  if (n.toId === null) return true;
  const child = (id: number) => people.find((p) => p.id === id)?.role === "child";
  return child(n.fromId) || child(n.toId);
}

export function toView(n: NoteData, people: NotePerson[]): NoteView {
  return { id: n.id, fromId: n.fromId, toId: n.toId, text: n.text, board: onBoard(n, people), open: recipients(n, people).filter((id) => !n.readBy.includes(id)) };
}
/** Am Wanddisplay alles, was aufs Board darf; am Handy nur die eigene, ungelesene Post. */
export const visibleNotes = (all: NoteView[], isDisplay: boolean, meId: number) =>
  all.filter((n) => (isDisplay ? n.board && n.open.length : n.open.includes(meId))).map((n) => (isDisplay ? n : { ...n, open: [meId] }));
