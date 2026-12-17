import { describe, expect, it } from "vitest";
import { describeMealieError } from "../src/lib/mealie-error";

describe("Mealie-Fehlermeldungen", () => {
  it("liest Mealies Fehlerformat", () => {
    expect(describeMealieError('{"detail":{"message":"Unknown Error","exception":"ValidationError"}}')).toBe("Unknown Error: ValidationError");
    expect(describeMealieError('{"detail":"Not authenticated"}')).toBe("Not authenticated");
    expect(describeMealieError('{"detail":{"details":"BAD_RECIPE_DATA"}}')).toBe("BAD_RECIPE_DATA");
  });
  it("kommt mit Text, HTML und Leerem klar", () => {
    expect(describeMealieError("Internal Server Error")).toBe("Internal Server Error");
    expect(describeMealieError("<html><body>502</body></html>")).toBe("");
    expect(describeMealieError("")).toBe("");
  });
});
