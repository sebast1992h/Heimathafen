import { describe, expect, it } from "vitest";
import {
  ageGroup, amountText, planTripReminders, audienceText, countdownText, generate, planUpdate, qtyFor, rangeText, canRestore, dropPlan, tripDays, tripState, weatherNeeds, weatherText,
  type ExistingItem, type GearRule, type GenItem, type TripInput,
} from "../src/lib/trip-core";
import { parseDaily } from "../src/lib/weather";
import { SEED_CATEGORIES, SEED_GEAR, SEED_TYPES } from "../src/lib/trip-seed";

const rule = (r: Partial<GearRule>): GearRule => ({
  id: 1, name: "Ding", categoryId: null, scope: "each", groups: [], userIds: [], species: [], amount: 1, perDay: false, maxQty: null,
  phase: "pack", overnight: false, always: true, typeIds: [], weather: null, ...r,
});
// Startvorlage so, wie sie nach dem Übernehmen in der Datenbank steht
const typeId = (k: string) => SEED_TYPES.findIndex((t) => t.key === k) + 1;
const SEED: GearRule[] = SEED_GEAR.map((g, i) => rule({
  id: i + 1, name: g.name, scope: g.scope, groups: g.groups ?? [], species: g.species ?? [], amount: g.amount ?? 1, perDay: !!g.perDay, maxQty: g.max ?? null,
  phase: g.phase ?? "pack", overnight: !!g.overnight, always: !g.types, typeIds: (g.types ?? []).map(typeId), weather: g.weather ?? null,
}));
const MAMA = { id: 1, group: "adult" as const }, PAPA = { id: 2, group: "adult" as const }, EMMA = { id: 3, group: "child" as const }, BEN = { id: 4, group: "toddler" as const };
const BELLO = { id: 1, name: "Bello", species: "dog" };
const OSTSEE: TripInput = { from: "2027-07-17", to: "2027-07-24", typeIds: [typeId("strand"), typeId("auto")], people: [MAMA, PAPA, EMMA, BEN], pets: [BELLO], petsHome: [] };

describe("Altersgruppe", () => {
  const g = (birthday: string | null, on: string, role = "child") => ageGroup({ birthday, role }, on);
  it("wechselt genau am Geburtstag", () => {
    expect(g("2026-07-17", "2027-07-16")).toBe("baby"); expect(g("2026-07-17", "2027-07-17")).toBe("toddler");
    expect(g("2023-07-17", "2027-07-16")).toBe("toddler"); expect(g("2023-07-17", "2027-07-17")).toBe("child");
    expect(g("2015-07-17", "2027-07-16")).toBe("child"); expect(g("2015-07-17", "2027-07-17")).toBe("teen");
    expect(g("2009-07-17", "2027-07-16")).toBe("teen"); expect(g("2009-07-17", "2027-07-17")).toBe("adult");
  });
  it("29. Februar und Geburt nach der Abreise", () => {
    expect(g("2024-02-29", "2025-02-28")).toBe("baby"); expect(g("2024-02-29", "2025-03-01")).toBe("toddler"); expect(g("2027-12-01", "2027-07-17")).toBe("baby");
  });
  it("ohne Geburtsdatum nach Rolle", () => {
    expect(g(null, "2027-07-17", "parent")).toBe("adult"); expect(g(null, "2027-07-17", "admin")).toBe("adult"); expect(g(null, "2027-07-17")).toBe("child");
  });
});

describe("Mengen", () => {
  const q = (amount: number, days: number, maxQty: number | null = null) => qtyFor({ amount, perDay: true, maxQty }, days);
  it("rundet auf, mindestens 1, höchstens Obergrenze", () => {
    expect(q(1, 8, 7)).toBe(7); expect(q(1, 5, 7)).toBe(5); expect(q(0.3, 8)).toBe(3); expect(q(0.25, 1)).toBe(1); expect(q(0, 8)).toBe(1);
    expect(qtyFor({ amount: 2, perDay: false, maxQty: null }, 8)).toBe(2);
  });
  it("Gleitkommafehler machen nicht eins mehr", () => {
    expect(q(0.07, 100)).toBe(7); expect(q(1.1, 30)).toBe(33);
    for (let d = 1; d <= 60; d++) expect(q(0.1, d)).toBe(Math.max(1, Math.floor((d + 9) / 10)));
  });
  it("An- und Abreisetag zählen mit, auch über die Zeitumstellung", () => {
    expect(tripDays("2027-07-17", "2027-07-24")).toBe(8); expect(tripDays("2027-08-01", "2027-08-01")).toBe(1); expect(tripDays("2027-03-27", "2027-03-29")).toBe(3);
  });
});

describe("Packliste erzeugen", () => {
  it("Beispielreise aus dem Konzept: 122 Einträge", () => {
    const l = generate(SEED, OSTSEE);
    expect(l).toHaveLength(122);
    expect(["before", "pack", "last"].map((p) => l.filter((i) => i.phase === p).length)).toEqual([5, 89, 28]);
    const of = (name: string, userId: number | null) => l.find((i) => i.name === name && i.userId === userId)?.qty;
    expect(of("T-Shirts", 1)).toBe(7); expect(of("T-Shirts", 4)).toBe(10); expect(of("Windeln", 4)).toBe(32); expect(of("Windeln", 3)).toBeUndefined();
  });
  it("Tagesausflug: nichts mit Übernachtung", () => {
    const l = generate(SEED, { ...OSTSEE, to: OSTSEE.from, typeIds: [typeId("bad")], pets: [], petsHome: [BELLO] });
    expect(l.some((i) => i.name === "Zahnbürste" || i.name.startsWith("Tiersitter"))).toBe(false);
    expect(l.some((i) => i.name === "Badesachen")).toBe(true);
  });
  it("Haustier zu Hause: Tiersitter statt Futter", () => {
    const l = generate(SEED, { ...OSTSEE, pets: [], petsHome: [BELLO] });
    expect(l.filter((i) => i.name === "Tiersitter organisieren (Bello)")).toHaveLength(1);
    expect(l.some((i) => i.name.startsWith("Futter"))).toBe(false);
  });
  it("„einmal für alle“ mit Bedingung", () => {
    const buggy = (people: TripInput["people"]) => generate(SEED, { ...OSTSEE, people }).some((i) => i.name === "Kinderwagen oder Buggy");
    expect(buggy([MAMA, BEN])).toBe(true); expect(buggy([MAMA, EMMA])).toBe(false);
  });
  it("Altersgruppe oder bestimmte Person", () => {
    const l = generate([rule({ groups: ["toddler"], userIds: [2] })], OSTSEE);
    expect(l.map((i) => i.userId)).toEqual([2, 4]);
  });
  it("mehrere Reisearten und Doppeltes: ein Eintrag mit der größeren Menge", () => {
    const l = generate([rule({ id: 1, name: "Socken", amount: 2 }), rule({ id: 2, name: " socken ", amount: 5, always: false, typeIds: [9] })], { ...OSTSEE, typeIds: [9], people: [MAMA] });
    expect(l).toHaveLength(1); expect(l[0]).toMatchObject({ gearId: 1, qty: 5 });
  });
  it("ohne Reiseart nur Grundausstattung, ohne Zuordnung nie", () => {
    const l = generate([rule({ id: 1, name: "A" }), rule({ id: 2, name: "B", always: false, typeIds: [3] }), rule({ id: 3, name: "C", always: false })], { ...OSTSEE, typeIds: [], people: [MAMA] });
    expect(l.map((i) => i.name)).toEqual(["A"]);
  });
  it("Wetter-Einträge nur als Vorschlag", () => {
    expect(generate(SEED, OSTSEE).some((i) => i.name === "Regenschirm")).toBe(false);
    expect(generate(SEED, OSTSEE, "rain")).toHaveLength(7);
  });
});

describe("Reise ändern", () => {
  const ex = (id: number, i: Partial<ExistingItem>): ExistingItem => ({ id, gearId: id, name: `N${id}`, userId: null, petId: null, qty: 1, origin: "template", checked: false, edited: false, dismissed: false, ...i });
  const want = (gearId: number, qty = 1, name = `N${gearId}`): GenItem => ({ gearId, name, categoryId: null, qty, phase: "pack", userId: null, petId: null });
  it("ändert nur Unberührtes", () => {
    const p = planUpdate(
      [ex(1, {}), ex(2, {}), ex(3, { checked: true }), ex(4, { edited: true, qty: 9 }), ex(5, { origin: "manual", gearId: null }), ex(6, { checked: true }), ex(7, { dismissed: true }), ex(8, { edited: true }), ex(9, { origin: "weather" })],
      [want(1, 3), want(3, 4), want(4, 2), want(7), want(10)],
    );
    expect(p).toEqual({ add: [want(10)], qty: [{ id: 1, qty: 3 }], remove: [2] });
  });
  it("umbenannte Einträge werden nicht doppelt angelegt", () => {
    expect(planUpdate([ex(1, { name: "Mein Name", edited: true })], [want(1)])).toEqual({ add: [], qty: [], remove: [] });
    expect(planUpdate([ex(1, { gearId: 99 })], [want(1)]).add).toHaveLength(0); // Vorlage neu angelegt, gleicher Name
  });
  it("selbst Ergänztes verhindert eine Dopplung", () => {
    expect(planUpdate([ex(5, { origin: "manual", gearId: null, name: "n1" })], [want(1, 2)])).toEqual({ add: [], qty: [], remove: [] });
  });
  it("gleiche Reise ergibt keine Änderung", () => {
    const l = generate(SEED, OSTSEE).map((i, n) => ({ ...i, id: n + 1, origin: "template" as const, checked: n % 2 === 0, edited: false, dismissed: false }));
    expect(planUpdate(l, generate(SEED, OSTSEE))).toEqual({ add: [], qty: [], remove: [] });
  });
});

describe("Anzeige und Status", () => {
  it("Texte", () => {
    expect(countdownText("2027-07-17", "2027-07-12")).toBe("noch 5 Tage"); expect(countdownText("2027-07-17", "2027-07-16")).toBe("morgen");
    expect(countdownText("2027-07-17", "2027-07-17")).toBe("heute"); expect(countdownText("2027-07-17", "2027-07-18")).toBeNull();
    expect(rangeText("2027-07-17", "2027-07-24", "2027-07-12")).toBe("17.–24.07."); expect(rangeText("2027-01-30", "2027-02-03", "2027-01-01")).toBe("30.01.–03.02.");
    expect(rangeText("2027-08-01", "2027-08-01", "2026-12-23")).toBe("01.08.2027");
    expect(amountText({ amount: 1.5, perDay: true, maxQty: 10 })).toBe("1,5 pro Tag, höchstens 10"); expect(amountText({ amount: 2, perDay: false, maxQty: null })).toBe("2 Stück");
    const who = (g: Partial<GearRule>) => audienceText(rule(g), (id) => ({ 2: "Papa" })[id], (k) => (k === "dog" ? "Hund" : k));
    expect(who({})).toBe("alle Personen"); expect(who({ groups: ["adult", "teen", "child", "toddler"] })).toBe("alle außer Baby");
    expect(who({ groups: ["child"], userIds: [2] })).toBe("Kind, Papa"); expect(who({ scope: "once", groups: ["baby", "toddler"] })).toBe("einmal, wenn dabei: Baby, Kleinkind");
    expect(who({ scope: "pet", species: ["dog"] })).toBe("Hund");
  });
  it("Rückblick 14 Tage lang, dann Archiv", () => {
    const t = { toDate: "2027-07-24", reviewedAt: null, archivedAt: null };
    expect(tripState(t, "2027-07-24")).toBe("planned"); expect(tripState(t, "2027-07-25")).toBe("review"); expect(tripState(t, "2027-08-07")).toBe("review");
    expect(tripState(t, "2027-08-08")).toBe("archive"); expect(tripState({ ...t, reviewedAt: 1 }, "2027-07-25")).toBe("archive"); expect(tripState({ ...t, archivedAt: 1 }, "2027-07-01")).toBe("archive");
  });
});

describe("Startvorlage", () => {
  it("Schlüssel eindeutig, Verweise gültig", () => {
    expect(new Set(SEED_GEAR.map((g) => g.key)).size).toBe(SEED_GEAR.length);
    for (const g of SEED_GEAR) {
      expect(SEED_CATEGORIES.some((c) => c.key === g.cat), g.key).toBe(true);
      for (const t of g.types ?? []) expect(SEED_TYPES.some((x) => x.key === t), g.key).toBe(true);
    }
  });
});

describe("Erinnerungen", () => {
  const t = { id: 4, title: "Ostsee", emoji: "🏖️", from: "2027-07-17", createdToday: false, openBefore: ["A", "B", "C", "D"], openPack: 1, openLast: 9 };
  const at = (today: string, x = {}, min = 17 * 60) => planTripReminders([{ ...t, ...x }], [1, 2], today, min);
  it("7, 2 und 1 Tag vorher, je Stufe ein Schlüssel", () => {
    expect(at("2027-07-09")).toHaveLength(0); expect(at("2027-07-17")).toHaveLength(0); expect(at("2027-07-18")).toHaveLength(0);
    expect(at("2027-07-10").map((r) => r.dedupeKey)).toEqual(["trip:4:2027-07-17:7", "trip:4:2027-07-17:7"]);
    expect(new Set(["10", "11", "12", "13", "14"].map((d) => at(`2027-07-${d}`)[0].dedupeKey)).size).toBe(1);
    expect(at("2027-07-15")[0].dedupeKey).toMatch(/:2$/); expect(at("2027-07-16")[0].dedupeKey).toMatch(/:1$/);
  });
  it("Text", () => {
    expect(at("2027-07-10")[0]).toMatchObject({ title: "🏖️ Ostsee: noch 7 Tage", body: "Vorher erledigen: A, B, C und 1 weitere · 1 Eintrag einzupacken", url: "/listen/packen/4" });
    expect(at("2027-07-16", { openBefore: [] })[0]).toMatchObject({ title: "🏖️ Ostsee: morgen geht’s los", body: "1 Eintrag einzupacken · 9 Einträge kurz vor Abfahrt" });
  });
  it("erst ab 17 Uhr, nicht direkt nach dem Anlegen, nicht wenn alles erledigt ist", () => {
    expect(at("2027-07-10", {}, 17 * 60 - 1)).toHaveLength(0); expect(at("2027-07-12", { createdToday: true })).toHaveLength(0); expect(at("2027-07-16", { createdToday: true })).toHaveLength(2);
    expect(at("2027-07-10", { openBefore: [], openPack: 0 })).toHaveLength(0); expect(at("2027-07-16", { openBefore: [], openPack: 0, openLast: 0 })).toHaveLength(0);
  });
});

describe("Wetter am Reiseziel", () => {
  const d = (date: string, max: number, rain = 0, code = 1, min = max - 5) => ({ date, max, min, rain, code });
  it("Schwellen", () => {
    const keys = (x: ReturnType<typeof d>) => weatherNeeds([x]).map((n) => n.key);
    expect(keys(d("2027-07-17", 20, 49))).toEqual([]); expect(keys(d("2027-07-17", 20, 50))).toEqual(["rain"]); expect(keys(d("2027-07-17", 20, 20, 63))).toEqual(["rain"]);
    expect(keys(d("2027-07-17", 24))).toEqual([]); expect(keys(d("2027-07-17", 25))).toEqual(["hot"]); expect(keys(d("2027-07-17", 10))).toEqual(["cold"]); expect(keys(d("2027-07-17", 0, 80, 73))).toEqual(["cold", "snow"]);
  });
  it("Text", () => {
    const [r] = weatherNeeds([d("2027-07-22", 19, 70), d("2027-07-23", 19, 60)]);
    expect(weatherText(r)).toBe("Regen am Do 22.07. und Fr 23.07. (Risiko bis 70 %)");
    expect(weatherText(weatherNeeds([17, 18, 19, 20].map((n) => d(`2027-07-${n}`, 30)))[0])).toBe("Hitze an 4 Tagen (bis 30°)");
    expect(weatherText(weatherNeeds([d("2027-01-17", 3, 0, 1, -4)])[0])).toBe("Kälte am So 17.01. (nachts bis -4°)");
  });
  it("liest Tageswerte, lückenhafte Tage entfallen", () => {
    expect(parseDaily({ daily: { time: ["2027-07-17", "2027-07-18"], temperature_2m_max: [20.4, null], temperature_2m_min: [11.6, null], precipitation_probability_max: [null, 1], weather_code: [3, 3] } })).toEqual([{ date: "2027-07-17", max: 20, min: 12, rain: 0, code: 3 }]);
    expect(parseDaily({})).toBeNull();
  });
});

describe("Rückblick", () => {
  it("nimmt Vorlagen nur bei den Reisearten dieser Reise weg", () => {
    expect(dropPlan({ always: false, typeIds: [1, 2, 3] }, [2, 9])).toEqual({ types: [2] });
    expect(dropPlan({ always: false, typeIds: [1, 2] }, [1, 2])).toBe("delete");
    expect(dropPlan({ always: true, typeIds: [] }, [1])).toBe("delete");
    expect(dropPlan({ always: false, typeIds: [4] }, [1])).toBeNull(); // Vorlage inzwischen geändert
  });
  it("Wiederherstellen bis 14 Tage nach der Reise", () => {
    expect(canRestore("2027-07-24", "2027-07-20")).toBe(true); expect(canRestore("2027-07-24", "2027-08-07")).toBe(true); expect(canRestore("2027-07-24", "2027-08-08")).toBe(false);
  });
});
