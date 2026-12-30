// Notfall: neues Passwort für ein Profil, wenn niemand mehr hineinkommt. Läuft nur auf dem Server:
//   docker exec heimathafen node reset-password.mjs              zeigt die Anmeldungen
//   docker exec heimathafen node reset-password.mjs <E-Mail>     setzt ein neues Passwort und zeigt es an
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

const file = path.join(process.env.DATA_DIR ?? path.join(process.cwd(), "data"), "heimathafen.db");
if (!fs.existsSync(file)) {
  console.error(`Keine Datenbank unter ${file} gefunden.`);
  process.exit(1);
}
const db = new Database(file);
const ROLES = { admin: "Admin", parent: "Elternteil", child: "Kind" };
const logins = db.prepare("select id, name, role, email from users where email is not null and active = 1 order by id").all();
const list = () => logins.map((u) => `  ${u.email}  (${u.name}, ${ROLES[u.role]})`).join("\n");

const email = (process.argv[2] ?? "").trim().toLowerCase();
if (!email) {
  console.log(`Aufruf: node reset-password.mjs <E-Mail>\n\nAnmeldungen:\n${list()}`);
  process.exit(0);
}
const user = logins.find((u) => u.email === email);
if (!user) {
  console.error(`Keine Anmeldung mit „${email}“.\n\nAnmeldungen:\n${list()}`);
  process.exit(1);
}

// ohne leicht verwechselbare Zeichen (0/O, 1/l/I)
const ABC = "abcdefghijkmnpqrstuvwxyz23456789";
const password = Array.from({ length: 12 }, () => ABC[crypto.randomInt(ABC.length)]).join("");
const salt = crypto.randomBytes(16);
const hash = `s1$${salt.toString("hex")}$${crypto.scryptSync(password, salt, 64).toString("hex")}`; // wie hashSecret in src/lib/auth.ts
db.transaction(() => {
  db.prepare("update users set password_hash = ? where id = ?").run(hash, user.id);
  db.prepare("delete from sessions where user_id = ?").run(user.id); // überall abmelden
})();
db.close();
console.log(`Neues Passwort für ${user.name} (${user.email}):\n\n  ${password}\n\nBitte jetzt anmelden und unter Verwaltung → Familie ein eigenes Passwort setzen.`);
