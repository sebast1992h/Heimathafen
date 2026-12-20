import { describe, expect, it } from "vitest";
import { minutesText, planChoreReminders, planEventReminders, wallMin } from "@/lib/reminders";

const ev = (o: Partial<Parameters<typeof planEventReminders>[0][number]> = {}) => ({
  title: "Zahnarzt", emoji: "🦷", date: "2026-12-21", endDate: null, startTime: "15:00", endTime: "16:00", allDay: false, repeat: "none",
  location: "Praxis", personIds: [2], remindMin: null, ...o,
});
const users = [{ id: 2, remEventMin: 30 }, { id: 3, remEventMin: 0 }, { id: 4, remEventMin: 60 }];
const at = (d: string, t: string) => wallMin(d, t);

describe("Termin-Erinnerungen", () => {
  it("noch zu früh, dann fällig, dann vorbei", () => {
    expect(planEventReminders([ev()], users, "2026-12-21", at("2026-12-21", "14:29"))).toEqual([]);
    const p = planEventReminders([ev()], users, "2026-12-21", at("2026-12-21", "14:30"));
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({ userId: 2, title: "🦷 Zahnarzt", body: "In 30 Minuten · 15:00 Uhr · Praxis", url: "/kalender?v=day&d=2026-12-21", dedupeKey: "ev:2026-12-21:15:00:Zahnarzt" });
    expect(planEventReminders([ev()], users, "2026-12-21", at("2026-12-21", "15:04"))).toHaveLength(1); // Gnadenfrist nach Beginn
    expect(planEventReminders([ev()], users, "2026-12-21", at("2026-12-21", "15:05"))).toEqual([]);
  });
  it("Person mit 'Aus' bekommt nichts, ganze Familie geht an alle", () => {
    expect(planEventReminders([ev({ personIds: [3] })], users, "2026-12-21", at("2026-12-21", "14:50"))).toEqual([]);
    const all = planEventReminders([ev({ personIds: [] })], users, "2026-12-21", at("2026-12-21", "14:50"));
    expect(all.map((x) => x.userId).sort()).toEqual([2, 4]); // 3 hat Erinnerungen aus
  });
  it("Einstellung am Termin geht vor: keine, bei Beginn, 1 Tag", () => {
    expect(planEventReminders([ev({ remindMin: -1 })], users, "2026-12-21", at("2026-12-21", "14:50"))).toEqual([]);
    expect(planEventReminders([ev({ remindMin: 0, personIds: [3] })], users, "2026-12-21", at("2026-12-21", "14:59"))).toEqual([]);
    expect(planEventReminders([ev({ remindMin: 0, personIds: [3] })], users, "2026-12-21", at("2026-12-21", "15:00"))).toHaveLength(1);
    const day = planEventReminders([ev({ remindMin: 1440 })], users, "2026-12-20", at("2026-12-20", "15:00"));
    expect(day).toHaveLength(1);
    expect(day[0].url).toBe("/kalender?v=day&d=2026-12-21");
  });
  it("ganztägig, Serien und Termin von morgen früh", () => {
    expect(planEventReminders([ev({ allDay: true, startTime: null })], users, "2026-12-21", at("2026-12-21", "14:50"))).toEqual([]);
    const w = ev({ date: "2026-12-14", repeat: "weekly" });
    expect(planEventReminders([w], users, "2026-12-21", at("2026-12-21", "14:40"))).toHaveLength(1);
    expect(planEventReminders([w], users, "2026-12-22", at("2026-12-22", "14:40"))).toEqual([]);
    const early = ev({ date: "2026-12-22", startTime: "00:30" });
    expect(planEventReminders([early], users, "2026-12-21", at("2026-12-21", "23:45"))).toEqual([]); // 30 Min vorher wäre erst 00:00
    expect(planEventReminders([early], users, "2026-12-21", at("2026-12-22", "00:00"))).toHaveLength(1); // jetzt 00:00 Uhr am Folgetag
    expect(planEventReminders([{ ...early, remindMin: 60 }], users, "2026-12-21", at("2026-12-21", "23:45"))).toHaveLength(1);
  });
  it("Text", () => {
    expect(minutesText(0)).toBe("Jetzt");
    expect(minutesText(1)).toBe("In 1 Minute");
    expect(minutesText(90)).toBe("In 1 Std 30 Min");
    expect(minutesText(120)).toBe("In 2 Std");
  });
});

const ch = (o = {}) => ({ id: 1, title: "Müll raus", emoji: "🗑️", points: 2, assigneeId: 2, remindTime: "17:00", days: "", startsOn: "2026-12-01", onceDate: null, backlog: false, active: true, ...o });
describe("Aufgaben-Erinnerungen", () => {
  const login = new Set([2]);
  it("zur Uhrzeit, nur wenn offen, bis 3 Stunden danach", () => {
    expect(planChoreReminders([ch()], login, new Set(), "2026-12-21", at("2026-12-21", "16:59"))).toEqual([]);
    const p = planChoreReminders([ch()], login, new Set(), "2026-12-21", at("2026-12-21", "17:00"));
    expect(p).toEqual([{ userId: 2, kind: "chore", title: "🗑️ Müll raus", body: "Noch offen · +2 Punkte", url: "/aufgaben", dedupeKey: "chore:1:2026-12-21" }]);
    expect(planChoreReminders([ch()], login, new Set([1]), "2026-12-21", at("2026-12-21", "17:30"))).toEqual([]);
    expect(planChoreReminders([ch()], login, new Set(), "2026-12-21", at("2026-12-21", "19:59"))).toHaveLength(1);
    expect(planChoreReminders([ch()], login, new Set(), "2026-12-21", at("2026-12-21", "20:00"))).toEqual([]);
  });
  it("Wochentage, Backlog, ohne Person oder ohne Anmeldung", () => {
    expect(planChoreReminders([ch({ days: "1" })], login, new Set(), "2026-12-22", at("2026-12-22", "17:10"))).toEqual([]); // Dienstag
    expect(planChoreReminders([ch({ days: "1" })], login, new Set(), "2026-12-21", at("2026-12-21", "17:10"))).toHaveLength(1); // Montag
    expect(planChoreReminders([ch({ backlog: true })], login, new Set(), "2026-12-21", at("2026-12-21", "17:10"))).toEqual([]);
    expect(planChoreReminders([ch({ assigneeId: null })], login, new Set(), "2026-12-21", at("2026-12-21", "17:10"))).toEqual([]);
    expect(planChoreReminders([ch({ assigneeId: 9 })], login, new Set(), "2026-12-21", at("2026-12-21", "17:10"))).toEqual([]);
    expect(planChoreReminders([ch({ remindTime: null })], login, new Set(), "2026-12-21", at("2026-12-21", "17:10"))).toEqual([]);
  });
});
