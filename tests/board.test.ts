import { describe, expect, it } from "vitest";
import { framePhase, shouldReturn } from "../src/lib/board-core";

describe("Familien-Tafel", () => {
  const b = { photoSec: 60, boardSec: 30 };
  it("wechselt nach der Ruhezeit zwischen Fotos und Tafel", () => {
    const at = (s: number) => framePhase(5 * 60_000 + s * 1000, 5, b);
    expect([at(0), at(59), at(60), at(89), at(90), at(150)]).toEqual(["photos", "photos", "board", "board", "photos", "board"]);
  });
  const o = { backMin: 1, idleMs: 61_000, path: "/kalender", busy: false };
  it("kehrt nach der eingestellten Zeit zurück", () => {
    expect(shouldReturn(o)).toBe(true);
    expect(shouldReturn({ ...o, idleMs: 59_000 })).toBe(false);
    expect(shouldReturn({ ...o, backMin: 0 })).toBe(false);
    for (const path of ["/tafel", "/morgen"]) expect(shouldReturn({ ...o, path })).toBe(false);
    expect(shouldReturn({ ...o, path: "/listen/packen/3", except: "/listen/packen/3" })).toBe(false);
  });
  it("lässt offene Dialoge und die Verwaltung zunächst in Ruhe", () => {
    expect(shouldReturn({ ...o, busy: true })).toBe(false);
    expect(shouldReturn({ ...o, path: "/verwaltung" })).toBe(false);
    expect(shouldReturn({ ...o, busy: true, idleMs: 10 * 60_000 })).toBe(true);
  });
});
