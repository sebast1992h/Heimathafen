import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "@/db";
import { UserError } from "./errors";

let cache = "";
/** Geheimnis für Signaturen und Verschlüsselung: APP_SECRET oder eine einmal erzeugte Datei im Datenordner. */
export function appSecret(): string {
  if (cache) return cache;
  if (process.env.APP_SECRET) return (cache = process.env.APP_SECRET);
  const file = path.join(DATA_DIR, ".secret");
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(file)) fs.writeFileSync(file, crypto.randomBytes(32).toString("hex"), { mode: 0o600 });
  return (cache = fs.readFileSync(file, "utf8").trim());
}

const key = () => crypto.createHash("sha256").update(`enc:${appSecret()}`).digest();

export function encrypt(plain: string): string {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["e1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), data.toString("base64url")].join(".");
}

const UNREADABLE = "Die gespeicherten Zugangsdaten lassen sich nicht mehr lesen (wurde APP_SECRET geändert?). Bitte die Verbindung neu einrichten.";

export function decrypt(stored: string): string {
  const [v, iv, tag, data] = stored.split(".");
  if (v !== "e1" || !iv || !tag || !data) throw new UserError(UNREADABLE);
  try {
    const d = crypto.createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
    d.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([d.update(Buffer.from(data, "base64url")), d.final()]).toString("utf8");
  } catch {
    throw new UserError(UNREADABLE);
  }
}
