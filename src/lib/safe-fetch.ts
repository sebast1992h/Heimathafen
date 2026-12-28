import dns from "node:dns/promises";
import net from "node:net";
import { UserError } from "./errors";

const UA = "Mozilla/5.0 (compatible; Heimathafen/1.0; +family-planner)";

function isPrivate(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const x = ip.toLowerCase();
  if (x === "::1" || x === "::" || x.startsWith("fc") || x.startsWith("fd") || x.startsWith("fe8") || x.startsWith("fe9") || x.startsWith("fea") || x.startsWith("feb")) return true;
  // IPv4 in IPv6-Verpackung (::ffff:a.b.c.d oder ::ffff:c0a8:1), 6to4, NAT64 und Teredo enthalten eine IPv4-Adresse: sicherheitshalber sperren
  if (x.startsWith("::ffff:")) {
    const rest = x.slice(7);
    if (rest.includes(".")) return isPrivate(rest);
    const [h, l] = rest.split(":").map((n) => parseInt(n, 16));
    return Number.isNaN(h) || Number.isNaN(l) ? true : isPrivate(`${h >> 8}.${h & 255}.${l >> 8}.${l & 255}`);
  }
  return x.startsWith("2002:") || x.startsWith("64:ff9b:") || x.startsWith("2001:0:") || x.startsWith("2001::");
}

/** Nur öffentliche Webadressen: schützt das Heimnetz davor, über Rezept-Links abgefragt zu werden. */
export async function assertPublic(u: URL) {
  if (!/^https?:$/.test(u.protocol)) throw new UserError("Nur http- und https-Adressen sind erlaubt.");
  if (process.env.ALLOW_PRIVATE_FETCH === "1") return; // nur für Tests
  const host = u.hostname.replace(/^\[|\]$/g, "");
  const addrs = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true }).catch(() => []);
  if (!addrs.length) throw new UserError("Die Adresse wurde nicht gefunden.");
  if (addrs.some((a) => isPrivate(a.address))) throw new UserError("Adressen im eigenen Netzwerk sind hier nicht erlaubt.");
}

export async function safeFetch(url: string, opts: { maxBytes: number; accept?: string }): Promise<{ body: Buffer; type: string; finalUrl: string }> {
  let cur = new URL(url);
  for (let hop = 0; hop < 5; hop++) {
    await assertPublic(cur);
    const r = await fetch(cur, {
      redirect: "manual", signal: AbortSignal.timeout(12_000),
      headers: { "user-agent": UA, accept: opts.accept ?? "*/*", "accept-language": "de,en;q=0.8" },
    });
    const loc = r.headers.get("location");
    if (r.status >= 300 && r.status < 400 && loc) {
      cur = new URL(loc, cur);
      continue;
    }
    if (!r.ok) throw new UserError(`Die Seite antwortet mit Fehler ${r.status}.`);
    const reader = r.body!.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > opts.maxBytes) {
        await reader.cancel();
        throw new UserError("Die Datei ist zu groß.");
      }
      chunks.push(value);
    }
    return { body: Buffer.concat(chunks), type: r.headers.get("content-type") ?? "", finalUrl: cur.toString() };
  }
  throw new UserError("Zu viele Weiterleitungen.");
}
