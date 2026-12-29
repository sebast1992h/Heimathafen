import { describe, expect, it } from "vitest";
import { dayState, eligible, progress, type CardChore, type DayState, type Done } from "@/lib/card-core";
import { addDays } from "@/lib/dates";

const chore = (id: number, o: Partial<CardChore> = {}): CardChore => ({ id, assigneeId: 1, rotateIds: "", petId: null, days: "", startsOn: "2026-01-01", onceDate: null, backlog: false, active: true, ...o });
const map = (...c: CardChore[]) => new Map(c.map((x) => [x.id, x]));
const done = (...d: [number, number | null, ("pending" | "approved")?][]) => new Map<string, Done>(d.map(([choreId, userId, status = "approved"]) => [`${choreId}:2026-03-02`, { choreId, userId, status, date: "2026-03-02" }]));
const DAY = "2026-03-02"; // Montag
const one = [{ userId: 1, choreIds: [1, 2] }];

describe("Tag", () => {
  const c = map(chore(1), chore(2));
  it("zählt erst, wenn alles erledigt und freigegeben ist", () => {
    expect(dayState(DAY, one, c, done([1, 1]), [], false)).toBe("open");
    expect(dayState(DAY, one, c, done([1, 1], [2, 1, "pending"]), [], false)).toBe("waiting");
    expect(dayState(DAY, one, c, done([1, 1], [2, 1]), [], false)).toBe("done");
  });
  it("ist neutral, wenn nichts fällig ist", () => {
    expect(dayState(DAY, one, map(chore(1, { days: "6" }), chore(2, { days: "7" })), new Map(), [], false)).toBe("none");
  });
  it("beachtet, wer beim Wechsel dran ist", () => {
    const rot = map(chore(1, { rotateIds: "1,2" }));
    const mine = [{ userId: 1, choreIds: [1] }];
    expect(dayState(DAY, mine, rot, new Map(), [], false)).toBe("open");
    // nachdem Person 1 erledigt hat, ist Person 2 dran
    const after = map(chore(1, { rotateIds: "1,2", history: [{ date: DAY, userId: 1 }] }));
    expect(dayState(addDays(DAY, 7), mine, after, new Map(), [], false)).toBe("none");
  });
  it("Aufgaben für alle zählen einzeln nur für den, der sie macht, im Team für alle", () => {
    const g = map(chore(1, { assigneeId: null }));
    const m = [{ userId: 1, choreIds: [1] }];
    expect(dayState(DAY, m, g, done([1, 2]), [], false)).toBe("open");
    expect(dayState(DAY, m, g, done([1, 2]), [], true)).toBe("done");
  });
  it("das Team braucht alle", () => {
    const t = map(chore(1), chore(3, { assigneeId: 2 }));
    const m = [{ userId: 1, choreIds: [1] }, { userId: 2, choreIds: [3] }];
    expect(dayState(DAY, m, t, done([1, 1]), [], true)).toBe("open");
    expect(dayState(DAY, m, t, done([1, 1], [3, 2]), [], true)).toBe("done");
  });
  it("einmalige, gelöschte und fremde Aufgaben passen nicht auf eine Karte", () => {
    for (const bad of [{ onceDate: DAY }, { active: false }, { backlog: true }, { assigneeId: 2 }]) expect(eligible(chore(1, bad), 1)).toBe(false);
    expect(eligible(chore(1, { assigneeId: null }), 1)).toBe(true);
  });
});

describe("Serie", () => {
  const run = (seq: string, o: { days?: number; repeats?: boolean; pause?: [number, number] } = {}) => {
    const S: Record<string, DayState> = { x: "done", "-": "open", w: "waiting", n: "none" };
    const day = (i: number) => addDays("2026-03-01", i);
    return progress({
      from: day(0), today: day(seq.length - 1), days: o.days ?? 3, repeats: o.repeats ?? false,
      pauses: o.pause ? [{ fromDate: day(o.pause[0]), toDate: day(o.pause[1]) }] : [],
      state: (d) => S[seq[Math.round((Date.parse(d) - Date.parse(day(0))) / 86_400_000)]],
    });
  };
  it("zählt am Stück und fängt nach einem verpassten Tag von vorn an", () => {
    expect(run("xx").streak).toBe(2);
    expect(run("xx-x").streak).toBe(1);
    expect(run("xxx").wonOn).toEqual(["2026-03-03"]);
  });
  it("der heutige offene Tag reißt noch nichts", () => expect(run("xx-").streak).toBe(2));
  it("freie und wartende Tage reißen nicht", () => {
    expect(run("xnx").streak).toBe(2);
    expect(run("xwx")).toMatchObject({ streak: 2, waiting: 1 });
  });
  it("Pause schützt, Erledigtes zählt trotzdem", () => {
    expect(run("xx--x", { days: 5, pause: [2, 3] }).streak).toBe(3);
    expect(run("xxxx", { days: 5, pause: [1, 3] }).streak).toBe(4);
    expect(run("xx--x", { days: 5, pause: [2, 2] }).streak).toBe(1);
  });
  it("wiederholt nur, wenn gewünscht", () => {
    expect(run("xxxxxx").wonOn).toHaveLength(1);
    expect(run("xxxxxx", { repeats: true }).wonOn).toHaveLength(2);
  });
});
