import { describe, expect, it } from "vitest";
import { clampInt, frameState, inSleep, safeSubfolder } from "../src/lib/frame-core";

const base = { sleepOn: true, sleepStart: "22:00", sleepEnd: "06:30" };
const m = (h: number, mi = 0) => h * 60 + mi;

describe("Ruhefenster", () => {
  it("geht über Mitternacht", () => {
    expect(inSleep(base, m(22))).toBe(true);
    expect(inSleep(base, m(23, 59))).toBe(true);
    expect(inSleep(base, m(0))).toBe(true);
    expect(inSleep(base, m(6, 29))).toBe(true);
    expect(inSleep(base, m(6, 30))).toBe(false);
    expect(inSleep(base, m(12))).toBe(false);
    expect(inSleep(base, m(21, 59))).toBe(false);
  });
  it("am selben Tag, aus, gleiche Zeiten", () => {
    const d = { sleepOn: true, sleepStart: "13:00", sleepEnd: "15:00" };
    expect(inSleep(d, m(14))).toBe(true); expect(inSleep(d, m(15))).toBe(false);
    expect(inSleep({ ...base, sleepOn: false }, m(23))).toBe(false);
    expect(inSleep({ sleepOn: true, sleepStart: "10:00", sleepEnd: "10:00" }, m(10))).toBe(false);
    expect(inSleep({ sleepOn: true, sleepStart: "xx", sleepEnd: "10:00" }, m(10))).toBe(false);
  });
});

describe("Zustand des Displays", () => {
  const o = { sleeping: false, morning: false, hasPhotos: true, frameOn: true, idleMs: 0, idleMin: 5 };
  it("Fotorahmen erst nach der Ruhezeit", () => {
    expect(frameState({ ...o, idleMs: 4 * 60_000 })).toBe("awake");
    expect(frameState({ ...o, idleMs: 5 * 60_000 })).toBe("frame");
  });
  it("kein Fotorahmen ohne Fotos, wenn aus, oder in der Morgenansicht", () => {
    const idle = { ...o, idleMs: 99 * 60_000 };
    expect(frameState({ ...idle, hasPhotos: false })).toBe("awake");
    expect(frameState({ ...idle, frameOn: false })).toBe("awake");
    expect(frameState({ ...idle, morning: true })).toBe("awake");
  });
  it("Ruhemodus hat Vorrang und weckt für 2 Minuten", () => {
    expect(frameState({ ...o, sleeping: true, idleMs: 0 })).toBe("awake");
    expect(frameState({ ...o, sleeping: true, idleMs: 119_000 })).toBe("awake");
    expect(frameState({ ...o, sleeping: true, idleMs: 120_000 })).toBe("sleep");
    expect(frameState({ ...o, sleeping: true, morning: true, idleMs: 999_999 })).toBe("awake");
    expect(frameState({ ...o, sleeping: true, frameOn: false, hasPhotos: false, idleMs: 999_999 })).toBe("sleep");
  });
});

describe("Ruhe von Home Assistant", () => {
  it("geht Morgenansicht, Berührung und Fotorahmen vor", () => {
    expect(frameState({ remote: true, sleeping: false, morning: true, hasPhotos: true, frameOn: true, idleMs: 0, idleMin: 5 })).toBe("sleep");
  });
});

describe("Morgenansicht hat Vorrang vor Ruhemodus und Fotorahmen", () => {
  const o = { sleeping: true, morning: true, hasPhotos: true, frameOn: true, idleMs: 9_999_999, idleMin: 5 };
  it("bleibt wach", () => { expect(frameState(o)).toBe("awake"); expect(frameState({ ...o, sleeping: false })).toBe("awake"); });
});

describe("Unterordner", () => {
  it("nimmt nur relative, saubere Pfade", () => {
    expect(safeSubfolder("")).toBe(""); expect(safeSubfolder("  Urlaub/2025/ ")).toBe("Urlaub/2025"); expect(safeSubfolder("\\Familie\\Bilder")).toBe("Familie/Bilder");
    for (const bad of ["..", "../x", "a/../b", "a//b", "a/./b", "a\u0000b"]) expect(safeSubfolder(bad)).toBeNull();
  });
});

describe("Zahlen begrenzen", () => {
  it("clampInt", () => {
    expect(clampInt("7", 1, 10, 5)).toBe(7); expect(clampInt("99", 1, 10, 5)).toBe(10); expect(clampInt("0", 1, 10, 5)).toBe(1);
    expect(clampInt("abc", 1, 10, 5)).toBe(5); expect(clampInt(null, 1, 10, 5)).toBe(5); expect(clampInt("", 1, 10, 5)).toBe(5);
  });
});
