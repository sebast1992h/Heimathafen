import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { isNewer, parseVersion, VERSION, versionLabel } from "../src/lib/version";
import { releaseNotes } from "../scripts/release-notes.mjs";

describe("Versionen", () => {
  it("vergleicht Zahlen, nicht Text", () => {
    expect(isNewer("0.10.0", "0.9.0")).toBe(true);
    expect(isNewer("v1.0.0", "0.9.9")).toBe(true);
    expect(isNewer("0.9.0", "0.9.0")).toBe(false);
    expect(isNewer("0.8.9", "0.9.0")).toBe(false);
    for (const s of ["", "1.0", "1.0.0-rc1", "<b>", 5, null]) expect(parseVersion(s)).toBeNull();
  });
  it("kennzeichnet Zwischenstände", () => {
    expect(versionLabel({})).toBe(VERSION);
    expect(versionLabel({ GIT_SHA: "abcdef1234", RELEASE: "1" })).toBe(VERSION);
    expect(versionLabel({ GIT_SHA: "abcdef1234", RELEASE: "" })).toBe(`${VERSION}+abcdef1`);
  });
  it("hat zur aktuellen Version einen Eintrag im Änderungsprotokoll", () => {
    const log = fs.readFileSync("CHANGELOG.md", "utf8");
    expect(releaseNotes(log, VERSION)).toBeTruthy();
    expect(releaseNotes("## 1.0.10\nx\n## 1.0.1 – 1.1.2027\n- a\n## 1.0.0\n- b", "1.0.1")).toBe("- a");
    expect(releaseNotes(log, "99.0.0")).toBeNull();
  });
});
