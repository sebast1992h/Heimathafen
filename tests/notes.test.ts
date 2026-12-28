import { describe, expect, it } from "vitest";
import { cleanNote, noteLength, onBoard, parsePhrases, toView, visibleNotes } from "@/lib/note-core";

const people = [{ id: 1, role: "admin" }, { id: 2, role: "parent" }, { id: 3, role: "child" }, { id: 4, role: "child" }];
const n = (id: number, fromId: number, toId: number | null, readBy: number[] = []) => ({ id, fromId, toId, text: "x", createdAt: 0, readBy });

describe("Familienpost", () => {
  it("zählt Emojis als ein Zeichen und säubert Text", () => {
    expect(noteLength("👨‍👩‍👧❤️")).toBe(2);
    expect(cleanNote("  a\n\n b ")).toBe("a b");
    expect(parsePhrases("Ich bin bei Lina\n\nIch bin bei Lina\n Danke ")).toEqual(["Ich bin bei Lina", "Danke"]);
  });
  it("hält Zettel zwischen Eltern vom Board fern", () => {
    expect(onBoard(n(1, 1, 2), people)).toBe(false);
    expect(onBoard(n(1, 1, 3), people)).toBe(true);
    expect(onBoard(n(1, 3, 1), people)).toBe(true);
    expect(onBoard(n(1, 1, null), people)).toBe(true);
  });
  it("Zettel an alle bleibt, bis jede Person außer dem Absender gelesen hat", () => {
    expect(toView(n(1, 1, null, [3]), people).open).toEqual([2, 4]);
    expect(toView(n(1, 1, null, [2, 3, 4]), people).open).toEqual([]);
  });
  it("zeigt am Handy nur die eigene Post, am Display alles fürs Board", () => {
    const all = [n(1, 1, 2), n(2, 1, 3), n(3, 3, null, [1])].map((x) => toView(x, people));
    expect(visibleNotes(all, false, 2).map((x) => x.id)).toEqual([1, 3]);
    expect(visibleNotes(all, false, 2)[0].open).toEqual([2]);
    expect(visibleNotes(all, true, 1).map((x) => x.id)).toEqual([2, 3]);
  });
});
