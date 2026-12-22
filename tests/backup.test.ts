import { describe, expect, it } from "vitest";
import { backupDue, backupName, clampKeep, parseBackupName, pickToDelete, unsafeTarLine } from "../src/lib/backup-core";

describe("Datensicherung", () => {
  it("Namen", () => {
    expect(backupName("2026-12-21", "14:05")).toBe("heimathafen-20261221-140500.tar.gz");
    expect(backupName("2026-12-21", "14:05:09", true)).toBe("heimathafen-vor-restore-20261221-140509.tar.gz");
    expect(parseBackupName("heimathafen-20261221-140500.tar.gz")).toMatchObject({ date: "2026-12-21", time: "14:05", safety: false });
    expect(parseBackupName("../etc/passwd")).toBeNull();
    expect(parseBackupName("heimathafen-20261221-140500.tar.gz.part")).toBeNull();
  });
  it("Aufbewahrung löscht nur Überzählige und nur eigene Dateien", () => {
    const n = (d: number) => `heimathafen-202612${String(d).padStart(2, "0")}-030000.tar.gz`;
    const names = [n(1), n(2), n(3), n(4), n(5), "foto.jpg", "heimathafen-vor-restore-20261201-000000.tar.gz"];
    expect(pickToDelete(names, 3).sort()).toEqual([n(1), n(2)]);
    expect(pickToDelete(names, 99)).toEqual([]);
    expect(pickToDelete(names, 0).sort()).toEqual([n(1), n(2), n(3), n(4)]); // mindestens 1 bleibt
    const safety = [1, 2, 3, 4, 5].map((d) => `heimathafen-vor-restore-202612${String(d).padStart(2, "0")}-000000.tar.gz`);
    expect(pickToDelete(safety, 7)).toEqual([safety[1], safety[0]]);
  });
  it("Zeitplan", () => {
    const o = { enabled: true, at: "03:00", today: "2026-12-21", now: "02:59", lastDate: "2026-12-20" };
    expect(backupDue(o)).toBe(false);
    expect(backupDue({ ...o, now: "03:00" })).toBe(true);
    expect(backupDue({ ...o, now: "15:00" })).toBe(true); // verpasst, nachholen
    expect(backupDue({ ...o, now: "15:00", lastDate: "2026-12-21" })).toBe(false);
    expect(backupDue({ ...o, now: "15:00", enabled: false })).toBe(false);
  });
  it("Anzahl", () => { expect(clampKeep("abc")).toBe(7); expect(clampKeep(0)).toBe(7); expect(clampKeep(500)).toBe(100); expect(clampKeep(3.4)).toBe(3); });
  it("Unsichere Archive", () => {
    expect(unsafeTarLine("-rw-r--r-- 0/0 1024 2026-12-21 14:00 ./heimathafen.db")).toBe(false);
    expect(unsafeTarLine("drwxr-xr-x 0/0 0 2026-12-21 14:00 ./images/")).toBe(false);
    expect(unsafeTarLine("lrwxrwxrwx 0/0 0 2026-12-21 14:00 ./x -> /etc/passwd")).toBe(true);
    expect(unsafeTarLine("-rw-r--r-- 0/0 1 2026-12-21 14:00 /etc/passwd")).toBe(true);
    expect(unsafeTarLine("-rw-r--r-- 0/0 1 2026-12-21 14:00 ./../../x")).toBe(true);
  });
});
