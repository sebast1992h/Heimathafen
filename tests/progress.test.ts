import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

// Echte Datenbank in einem Wegwerf-Ordner (Migrationen laufen wie im Betrieb).
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "hh-test-"));

describe("Tagesfortschritt je Person", () => {
  let progress: typeof import("../src/lib/queries").choreProgress;
  let ids: { mama: number; papa: number; luisa: number };
  beforeAll(async () => {
    const { getDb } = await import("../src/db");
    const s = await import("../src/db/schema");
    ({ choreProgress: progress } = await import("../src/lib/queries"));
    const db = getDb();
    const fam = db.insert(s.families).values({ name: "Test" }).returning().get().id;
    const user = (name: string) => db.insert(s.users).values({ familyId: fam, name }).returning().get().id;
    ids = { mama: user("Mama"), papa: user("Papa"), luisa: user("Luisa") };
    const chore = (title: string, assigneeId: number | null, extra: Partial<typeof s.chores.$inferInsert> = {}) =>
      db.insert(s.chores).values({ familyId: fam, title, assigneeId, startsOn: "2026-12-01", ...extra }).returning().get().id;
    const a = chore("A", ids.mama), b = chore("B", ids.mama), c = chore("C", ids.mama, { days: "1" }); // C nur montags
    chore("D", ids.papa); chore("E", null); chore("F", ids.mama, { active: false });
    chore("G", ids.mama, { onceDate: "2026-12-17", startsOn: "2026-12-17" });
    const done = (choreId: number, date: string, status: "pending" | "approved") =>
      db.insert(s.choreCompletions).values({ choreId, date, status, points: 0 }).run();
    done(a, "2026-12-16", "approved"); done(b, "2026-12-16", "pending"); done(c, "2026-12-14", "approved");
    (globalThis as any).__fam = fam;
  });

  it("zählt eigene Aufgaben des Tages, erledigt auch wartend auf Freigabe", () => {
    const p = progress((globalThis as any).__fam, "2026-12-16"); // ein Mittwoch
    expect(p[ids.mama]).toEqual({ done: 2, total: 2 }); // A, B (C nur montags, F inaktiv, G nur am 17.)
    expect(p[ids.papa]).toEqual({ done: 0, total: 1 });
  });
  it("Aufgaben für alle und Personen ohne Aufgaben zählen nicht", () => {
    const p = progress((globalThis as any).__fam, "2026-12-16");
    expect(p[ids.luisa]).toBeUndefined();
    expect(Object.values(p).reduce((n, x) => n + x.total, 0)).toBe(3);
  });
  it("berücksichtigt Wochentage und einmalige Aufgaben", () => {
    expect(progress((globalThis as any).__fam, "2026-12-14")[ids.mama]).toEqual({ done: 1, total: 3 }); // Montag: A, B, C; nur C erledigt
    expect(progress((globalThis as any).__fam, "2026-12-17")[ids.mama]).toEqual({ done: 0, total: 3 }); // A, B, G
  });
});
