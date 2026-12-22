import { describe, expect, it } from "vitest";
import { planSync, type LocalItem } from "../src/lib/bring-plan";

let n = 0;
const uuid = () => `new-${++n}`;
const item = (o: Partial<LocalItem> & { id: number }): LocalItem => ({
  bringUuid: null, text: "Milch", spec: "", checked: false, deleted: false, bringState: null, bringSpec: null, ...o,
});
const r = (u: string, name = "Milch", spec = "") => ({ uuid: u, name, spec });

describe("Bring!-Abgleich", () => {
  it("neuer lokaler Eintrag wird an Bring! gesendet", () => {
    const p = planSync([item({ id: 1, spec: "1 l" })], [], [], uuid);
    expect(p.push).toHaveLength(1);
    expect(p.push[0]).toMatchObject({ kind: "add", localId: 1, name: "Milch", spec: "1 l", after: { bringState: "purchase" } });
  });
  it("neuer, schon abgehakter Eintrag bleibt lokal", () => {
    expect(planSync([item({ id: 1, checked: true })], [], [], uuid)).toEqual({ push: [], patch: [], insert: [], removeLocal: [] });
  });
  it("neuer Eintrag aus Bring! wird übernommen, Verlauf nicht", () => {
    const p = planSync([], [r("a", "Brot", "Vollkorn")], [r("b", "Butter")], uuid);
    expect(p.insert).toEqual([{ text: "Brot", spec: "Vollkorn", bringUuid: "a" }]);
  });
  it("in Bring! abgehakt wird lokal abgehakt", () => {
    const p = planSync([item({ id: 1, bringUuid: "a", bringState: "purchase" })], [], [r("a")], uuid);
    expect(p.patch).toEqual([{ localId: 1, set: { checked: true, bringState: "recently" } }]);
  });
  it("in Bring! wieder auf die Liste gesetzt wird lokal wieder offen", () => {
    const p = planSync([item({ id: 1, bringUuid: "a", checked: true, bringState: "recently" })], [r("a", "Milch", "2 l")], [], uuid);
    expect(p.patch[0].set).toEqual({ checked: false, bringState: "purchase", spec: "2 l", bringSpec: "2 l" });
  });
  it("in Bring! gelöscht wird lokal gelöscht", () => {
    const p = planSync([item({ id: 1, bringUuid: "a", bringState: "purchase" })], [], [], uuid);
    expect(p.removeLocal).toEqual([1]);
  });
  it("aus dem Bring!-Verlauf gefallene, abgehakte Einträge verschwinden lokal", () => {
    const p = planSync([item({ id: 1, bringUuid: "a", checked: true, bringState: "recently" })], [], [], uuid);
    expect(p.removeLocal).toEqual([1]);
  });
  it("lokal abgehakt wird in Bring! abgehakt, lokal wieder geöffnet wird erneut hinzugefügt", () => {
    const a = planSync([item({ id: 1, bringUuid: "a", checked: true, bringState: "purchase" })], [r("a")], [], uuid);
    expect(a.push[0]).toMatchObject({ kind: "complete", after: { bringState: "recently" } });
    const b = planSync([item({ id: 1, bringUuid: "a", checked: false, bringState: "recently" })], [], [r("a")], uuid);
    expect(b.push[0]).toMatchObject({ kind: "add", uuid: "a", after: { bringState: "purchase" } });
  });
  it("lokal gelöscht wird in Bring! entfernt und danach lokal ganz gelöscht", () => {
    const p = planSync([item({ id: 1, bringUuid: "a", deleted: true, bringState: "purchase" })], [r("a")], [], uuid);
    expect(p.push[0]).toMatchObject({ kind: "remove", after: { deleteLocal: true } });
    expect(p.insert).toEqual([]); // wird nicht gleich wieder angelegt
  });
  it("lokal gelöscht und in Bring! schon weg: nur lokal aufräumen", () => {
    expect(planSync([item({ id: 1, bringUuid: "a", deleted: true, bringState: "purchase" })], [], [], uuid).removeLocal).toEqual([1]);
    expect(planSync([item({ id: 2, deleted: true })], [], [], uuid).removeLocal).toEqual([2]);
  });
  it("bei Änderungen auf beiden Seiten gewinnt Bring!", () => {
    // lokal abgehakt, in Bring! gelöscht
    const p = planSync([item({ id: 1, bringUuid: "a", checked: true, bringState: "purchase" })], [], [], uuid);
    expect(p.removeLocal).toEqual([1]);
    expect(p.push).toEqual([]);
  });
  it("geänderte Menge in Bring! wird übernommen", () => {
    const p = planSync([item({ id: 1, bringUuid: "a", spec: "1 l", bringState: "purchase" })], [r("a", "Milch", "2 l")], [], uuid);
    expect(p.patch).toEqual([{ localId: 1, set: { spec: "2 l", bringSpec: "2 l" } }]);
  });
  it("in Heimathafen geänderte Menge wird an Bring! gesendet", () => {
    const p = planSync([item({ id: 1, bringUuid: "a", spec: "2 l", bringSpec: "1 l", bringState: "purchase" })], [r("a", "Milch", "1 l")], [], uuid);
    expect(p.push[0]).toMatchObject({ kind: "add", uuid: "a", spec: "2 l", after: { bringState: "purchase", bringSpec: "2 l" } });
    expect(p.patch).toEqual([]);
  });
  it("Menge in beiden Listen geändert: Bring! gewinnt", () => {
    const p = planSync([item({ id: 1, bringUuid: "a", spec: "2 l", bringSpec: "1 l", bringState: "purchase" })], [r("a", "Milch", "3 l")], [], uuid);
    expect(p.patch).toEqual([{ localId: 1, set: { spec: "3 l", bringSpec: "3 l" } }]);
    expect(p.push).toEqual([]);
  });
  it("nichts zu tun, wenn beide Seiten übereinstimmen", () => {
    const p = planSync(
      [item({ id: 1, bringUuid: "a", bringState: "purchase", bringSpec: "" }), item({ id: 2, bringUuid: "b", checked: true, bringState: "recently" })],
      [r("a")], [r("b")], uuid);
    expect(p).toEqual({ push: [], patch: [], insert: [], removeLocal: [] });
  });
  it("Eintrag mit Uuid, den Bring! noch nie hatte, wird nachgeschickt", () => {
    const p = planSync([item({ id: 1, bringUuid: "x" })], [], [], uuid);
    expect(p.push[0]).toMatchObject({ kind: "add", uuid: "x" });
  });
});
