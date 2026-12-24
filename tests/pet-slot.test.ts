import { expect, it } from "vitest";
import { slotOfTime } from "../src/lib/pet-core";

it("ordnet Uhrzeiten den Abschnitten der Aufgaben-Ansicht zu", () => {
  expect(["00:00", "10:59", "11:00", "16:59", "17:00", "23:30"].map(slotOfTime)).toEqual(["morning", "morning", "day", "day", "evening", "evening"]);
});
