import { describe, expect, it } from "vitest";
import { parseTitle } from "../src/lib/prefix";
import { toSegments, toWall } from "../src/lib/gtime";
import { isBirthdayInWindow } from "../src/lib/birthdays";

const people = [
  { id: 1, name: "Mama" },
  { id: 2, name: "Papa" },
  { id: 3, name: "Luisa Heine", aliases: "Lu, Luischen" },
  { id: 4, name: "Paul" },
];

describe("Namen vor dem Titel", () => {
  it("erkennt einen Namen", () => {
    expect(parseTitle("Papa: Einkaufen gehen", people)).toEqual({ title: "Einkaufen gehen", personIds: [2], matched: true });
    expect(parseTitle("luisa:Turnen", people)).toMatchObject({ title: "Turnen", personIds: [3] });
    expect(parseTitle("Luisa : Turnen", people).personIds).toEqual([3]);
  });
  it("erkennt Kurznamen und Aliase", () => {
    expect(parseTitle("Lu: Schwimmen", people).personIds).toEqual([3]);
    expect(parseTitle("Luischen: Kino", people).personIds).toEqual([3]);
  });
  it("erkennt mehrere Namen", () => {
    expect(parseTitle("Mama und Papa: Elternabend", people).personIds).toEqual([1, 2]);
    expect(parseTitle("Mama/Papa: Essen", people).personIds).toEqual([1, 2]);
    expect(parseTitle("Mama, Papa & Paul: Ausflug", people).personIds).toEqual([1, 2, 4]);
    expect(parseTitle("Mama Papa: Kino", people)).toMatchObject({ title: "Kino", personIds: [1, 2] });
  });
  it("Alle und Familie bedeuten die ganze Familie", () => {
    expect(parseTitle("Alle: Grillen", people)).toEqual({ title: "Grillen", personIds: [], matched: true });
  });
  it("lässt Titel ohne bekannten Namen unverändert", () => {
    for (const t of ["Zahnarzt", "Termin: Zahnarzt", "Zahnarzt 10:30 Uhr", "Papa 10:30 Arzt", "Papa:", "Wichtig: Papa holt ab"]) {
      expect(parseTitle(t, people)).toEqual({ title: t, personIds: [], matched: false });
    }
  });
  it("mehrdeutige Namen werden nicht geraten", () => {
    const two = [{ id: 1, name: "Anna" }, { id: 2, name: "Anna K." , aliases: "Anna"}];
    expect(parseTitle("Anna: Kino", two).matched).toBe(false);
  });
});

describe("Google-Zeiten", () => {
  it("rechnet in die Familien-Zeitzone und beachtet die Sommerzeit", () => {
    expect(toWall("Europe/Berlin", "2026-03-29T01:30:00Z")).toEqual({ date: "2026-03-29", time: "03:30" });
    expect(toWall("Europe/Berlin", "2026-12-16T09:00:00+01:00")).toEqual({ date: "2026-12-16", time: "09:00" });
  });
  it("Ganztägig: Ende ist exklusiv", () => {
    expect(toSegments("Europe/Berlin", { date: "2026-12-16" }, { date: "2026-12-17" })[0]).toMatchObject({ date: "2026-12-16", endDate: null, allDay: true });
    expect(toSegments("Europe/Berlin", { date: "2026-12-16" }, { date: "2026-12-19" })[0]).toMatchObject({ date: "2026-12-16", endDate: "2026-12-18" });
  });
  it("Termin über Mitternacht wird je Tag geteilt", () => {
    const s = toSegments("Europe/Berlin", { dateTime: "2026-12-16T22:00:00+01:00" }, { dateTime: "2026-12-17T02:00:00+01:00" });
    expect(s.map((x) => [x.date, x.startTime, x.endTime])).toEqual([["2026-12-16", "22:00", "23:59"], ["2026-12-17", "00:00", "02:00"]]);
    const t = toSegments("Europe/Berlin", { dateTime: "2026-12-16T20:00:00+01:00" }, { dateTime: "2026-12-17T00:00:00+01:00" });
    expect(t.map((x) => [x.date, x.endTime])).toEqual([["2026-12-16", "23:59"]]);
  });
});

describe("Geburtstagsfenster", () => {
  it("begrenzt den Zeitraum auf heute und die folgenden 29 Tage", () => {
    expect(isBirthdayInWindow("2026-12-17", "2026-12-17")).toBe(true);
    expect(isBirthdayInWindow("2027-01-15", "2026-12-17")).toBe(true);
    expect(isBirthdayInWindow("2027-01-16", "2026-12-17")).toBe(false);
  });
  it("unterstützt Jahreswechsel und vergangene Daten", () => {
    expect(isBirthdayInWindow("2027-01-01", "2026-12-20")).toBe(true);
    expect(isBirthdayInWindow("2026-12-19", "2026-12-20")).toBe(false);
  });
});
