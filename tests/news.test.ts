import { expect, test } from "vitest";
import { NEWS } from "../src/lib/news";
import { isNewer, parseVersion, VERSION } from "../src/lib/version";

test("Neuigkeiten: absteigend sortiert, nichts aus der Zukunft, jede Version im Änderungsprotokoll", async () => {
  const log = (await import("node:fs")).readFileSync("CHANGELOG.md", "utf8");
  NEWS.forEach((r, i) => {
    expect(parseVersion(r.version)).not.toBeNull();
    expect(isNewer(r.version, VERSION)).toBe(false);
    if (i) expect(isNewer(NEWS[i - 1].version, r.version)).toBe(true);
    expect(log).toContain(`## ${r.version} `);
    expect(r.items.length).toBeGreaterThan(0);
    r.items.forEach((x) => expect(!!x.href).toBe(!!x.link));
  });
});
