import { describe, expect, it } from "vitest";
import { parseOldData, planImport, suggestPerson, suggestTarget, type OldData } from "../src/lib/trip-import";

// Aufbau wie die Antwort von GET /api/master-items im alten Tool (Prisma, include: vacationCategories, itemCategories, persons)
const item = (id: number, name: string, x: object = {}) => ({ id, name, factor: 1, isPerDay: false, vacationCategories: [], itemCategories: [], persons: [], ...x });
const FILE = [
  item(1, "Unterhosen", { factor: 1.2, isPerDay: true, itemCategories: [{ id: 2, name: "Klamotten", color: "#fff" }, { id: 3, name: "Sonstiges", color: null }], persons: [{ id: 7, name: "Emmi", role: "Kind" }, { id: 8, name: "Papa", role: null }] }),
  item(2, " Sonnen  schirm ", { vacationCategories: [{ id: 5, name: "Strandurlaub", icon: "sun" }] }),
  item(3, "Pass", { factor: 0, persons: [{ id: 9, name: "Oma", role: null }] }),
];
const ok = (x: unknown): OldData => { const r = parseOldData(JSON.stringify(x)); if ("error" in r) throw new Error(r.error); return r.data; };

describe("Import aus SmartFamilyChecklist", () => {
  it("liest Einträge, erste Kategorie zählt", () => {
    const d = ok(FILE);
    expect(d.items[0]).toEqual({ id: 1, name: "Unterhosen", factor: 1.2, perDay: true, typeIds: [], catId: 2, personIds: [7, 8] });
    expect(d.items[1].name).toBe("Sonnen schirm"); expect(d.items[2].factor).toBe(1);
    expect(d.persons.map((p) => p.name)).toEqual(["Emmi", "Oma", "Papa"]); expect(d.types).toEqual([{ id: 5, name: "Strandurlaub" }]);
  });
  it("weist Falsches verständlich ab", () => {
    for (const s of ["", "<html>", "{}", "null", "[1]", '[{"id":1}]', '[{"id":1,"name":"x"}]', JSON.stringify([item(1, "x", { persons: [{ id: "a", name: "b" }] })])])
      expect(parseOldData(s), s).toHaveProperty("error");
    expect(parseOldData("[]")).toEqual({ error: "Die Datei enthält keine Einträge." });
    expect(parseOldData("\uFEFF" + JSON.stringify(FILE))).toHaveProperty("data");
  });
  it("schlägt Ziele vor", () => {
    const t = [{ id: 1, name: "Strand & Baden" }, { id: 2, name: "Winter & Schnee" }, { id: 3, name: "Mit dem Auto", sourceKey: "sfc:9" }];
    expect(suggestTarget({ id: 5, name: "Strandurlaub" }, t)).toBe(1); expect(suggestTarget({ id: 5, name: "winter & schnee" }, t)).toBe(2);
    expect(suggestTarget({ id: 9, name: "Egal" }, t)).toBe(3); expect(suggestTarget({ id: 5, name: "Kurztrip" }, t)).toBe(0);
    const p = [{ id: 1, name: "Emma Muster", aliases: "Emmi, Em" }, { id: 2, name: "Papa", aliases: null }];
    expect(suggestPerson({ id: 1, name: "emmi" }, p)).toBe(1); expect(suggestPerson({ id: 1, name: "Emma" }, p)).toBe(1); expect(suggestPerson({ id: 1, name: "Oma" }, p)).toBeNull();
  });
  it("plant: behalten, ersetzen, schon importiert, Person fehlt", () => {
    const d = ok(FILE), persons = { 7: 3, 8: 2, 9: 0 };
    const have = [{ id: 50, name: "unterhosen", sourceKey: "seed:unterhosen" }];
    expect(planImport(d, { persons }, have, false)).toMatchObject({ insert: [{ id: 2 }], remove: [], kept: 1, noPerson: 1, already: 0 });
    const r = planImport(d, { persons }, have, true);
    expect(r.insert.map((i) => [i.id, i.userIds])).toEqual([[1, [3, 2]], [2, []]]); expect(r.remove).toEqual([50]);
    const again = planImport(d, { persons }, [{ id: 60, name: "Unterhosen", sourceKey: "sfc:1" }, { id: 61, name: "Umbenannt", sourceKey: "sfc:2" }], true);
    expect(again).toMatchObject({ insert: [], remove: [], already: 2 });
  });
  it("ordnet Tiere zu und trennt sie von Personen", () => {
    const d = ok(FILE);
    const r = planImport(d, { persons: { 7: 3, 8: -5, 9: -6 } }, [], false);
    expect(r.insert.map((i) => [i.id, i.scope, i.userIds, i.petIds, i.sourceKey])).toEqual([
      [1, "each", [3], [], "sfc:1"], [1, "pet", [], [5], "sfc:1:tier"], [2, "once", [], [], "sfc:2"], [3, "pet", [], [6], "sfc:3:tier"],
    ]);
    // schon einmal ohne die Tiere importiert: nur der Tier-Teil kommt dazu
    const have = [{ id: 1, name: "Unterhosen", sourceKey: "sfc:1" }, { id: 2, name: "Sonnen schirm", sourceKey: "sfc:2" }];
    const again = planImport(d, { persons: { 7: 3, 8: -5, 9: -6 } }, have, true);
    expect(again.insert.map((i) => i.sourceKey)).toEqual(["sfc:1:tier", "sfc:3:tier"]); expect(again.remove).toEqual([]); expect(again.already).toBe(1);
  });
});
