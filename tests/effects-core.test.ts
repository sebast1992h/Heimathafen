import { describe, expect, it } from "vitest";
import { audienceOf, birthdayPeople, flagsFor, parseEffects, silvester } from "../src/lib/effects-core";

const mia = { name: "Mia", role: "child", birthday: "2017-12-31" };
const papa = { name: "Papa", role: "admin", birthday: "1986-03-02", aliases: "Sebastian" };

describe("Effekte", () => {
  it("ist ohne Einstellung überall an und merkt sich Abgewähltes je Gerät", () => {
    expect(flagsFor(parseEffects(null), "child")).toEqual({ konfetti: true, schatz: true, geburtstag: true, silvester: true });
    const s = parseEffects('{"silvester":{"child":false}}');
    expect([s.silvester.child, s.silvester.display, s.konfetti.child]).toEqual([false, true, true]);
    expect(parseEffects("kaputt").schatz.parent).toBe(true);
  });
  it("unterscheidet Wanddisplay, Eltern und Kinder", () => {
    expect([audienceOf(true, "admin"), audienceOf(false, "parent"), audienceOf(false, "child")]).toEqual(["display", "parent", "child"]);
  });
  it("erkennt Geburtstage aus Geburtsdatum und Kalender", () => {
    expect(birthdayPeople([mia, papa], [], "2026-12-31")).toEqual([{ name: "Mia", age: 9 }]);
    expect(birthdayPeople([papa], ["Sebastians Geburtstag"], "2026-12-31")).toEqual([{ name: "Papa", age: null }]);
    expect(birthdayPeople([mia], ["Geburtstag von Mia"], "2026-05-01")).toEqual([{ name: "Mia", age: null }]);
    expect(birthdayPeople([mia], ["Miriam hat Geburtstag", "Oma Mialein"], "2026-05-01")).toEqual([]);
  });
  it("kennt die Zeiten rund um Silvester", () => {
    expect(silvester("2026-12-30", 1200).button).toBe(false);
    expect(silvester("2026-12-31", 600)).toMatchObject({ button: true, stars: false, midnight: false });
    expect(silvester("2026-12-31", 1100).stars).toBe(true);
    expect(silvester("2027-01-01", 2)).toMatchObject({ button: true, midnight: true, greeting: true });
    expect(silvester("2027-01-01", 600)).toMatchObject({ button: false, midnight: false, greeting: true });
  });
});
