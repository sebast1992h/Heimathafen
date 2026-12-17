import { describe, expect, it } from "vitest";
import { assertPublic } from "../src/lib/safe-fetch";
import { normalizeUrl } from "../src/lib/url";

describe("Schutz vor Adressen im eigenen Netz", () => {
  const bad = ["http://127.0.0.1/x", "http://localhost/x", "http://192.168.1.5:9925/", "http://10.0.0.2/", "http://172.20.1.1/", "http://169.254.169.254/latest", "http://[::1]/", "http://[fd00::1]/", "http://[::ffff:192.168.0.1]/", "http://[::ffff:7f00:1]/", "http://[2002:c0a8:0101::1]/", "http://[fe80::1]/", "ftp://8.8.8.8/x", "file:///etc/passwd"];
  for (const u of bad) it(`blockt ${u}`, async () => { await expect(assertPublic(new URL(u))).rejects.toThrow(); });
  it("erlaubt öffentliche Adressen", async () => {
    await expect(assertPublic(new URL("https://8.8.8.8/rezept"))).resolves.toBeUndefined();
    await expect(assertPublic(new URL("http://1.1.1.1/"))).resolves.toBeUndefined();
  });
});

describe("Mealie-Adresse", () => {
  it("ergänzt http und entfernt den Schrägstrich am Ende", () => {
    expect(normalizeUrl("192.168.1.20:9925")).toBe("http://192.168.1.20:9925");
    expect(normalizeUrl(" https://mealie.lan/ ")).toBe("https://mealie.lan");
    expect(normalizeUrl("")).toBeNull();
  });
});
