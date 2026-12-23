// Erzeugt THIRD-PARTY-LICENSES.txt aus den Laufzeit-Paketen. Nach Änderungen an den Abhängigkeiten: node scripts/licenses.mjs
import fs from "node:fs";
import path from "node:path";

const root = path.join(import.meta.dirname, "..");
const lock = JSON.parse(fs.readFileSync(path.join(root, "package-lock.json"), "utf8"));
const line = "=".repeat(78);
const parts = [`Lizenzen der in Heimathafen verwendeten Pakete Dritter

Heimathafen selbst steht unter der MIT-Lizenz (siehe LICENSE). Die folgenden Pakete
behalten ihre eigenen Lizenzen.

Hinweise:
- libvips und die darin enthaltenen Bibliotheken (über "sharp") stehen u. a. unter der LGPL-3.0.
  Sie werden unverändert als eigene, austauschbare Bibliotheksdatei verwendet.
  Quellcode: https://github.com/lovell/sharp-libvips und https://github.com/libvips/libvips
- web-push steht unter der MPL-2.0 und wird unverändert verwendet.
  Quellcode: https://github.com/web-push-libs/web-push
- caniuse-lite: Daten von caniuse.com, CC BY 4.0, https://github.com/browserslist/caniuse-lite
`];
const seen = new Set();
for (const [key, meta] of Object.entries(lock.packages).sort(([a], [b]) => a.localeCompare(b))) {
  if (!key || meta.dev) continue;
  const name = key.split("node_modules/").pop(), dir = path.join(root, key);
  const id = `${name}@${meta.version}`;
  if (seen.has(id)) continue;
  seen.add(id);
  const installed = fs.existsSync(dir);
  const files = installed ? fs.readdirSync(dir).filter((f) => /^(licen[sc]e|copying|notice|third-party)/i.test(f)).sort() : [];
  const texts = files.map((f) => fs.readFileSync(path.join(dir, f), "utf8").trim());
  // Die libvips-Pakete nennen ihre Bibliotheken und Lizenzen im README
  if (name === "@img/sharp-libvips-linux-x64" && installed) texts.push(fs.readFileSync(path.join(dir, "README.md"), "utf8").trim());
  const repo = `https://www.npmjs.com/package/${name}/v/${meta.version}`;
  parts.push(`${line}\n${id}  (${meta.license ?? "siehe Paket"})\n${repo}\n${line}\n\n${texts.join("\n\n") || "Kein eigener Lizenztext im Paket bzw. Paket für eine andere Plattform; Lizenz siehe oben."}\n`);
}
for (const f of ["LGPL-3", "GPL-3", "Apache-2.0", "MPL-2.0"]) {
  parts.push(`${line}\nVolltext ${f}\n${line}\n\n${fs.readFileSync(path.join(root, "scripts", "license-texts", `${f}.txt`), "utf8").trim()}\n`);
}
fs.writeFileSync(path.join(root, "THIRD-PARTY-LICENSES.txt"), parts.join("\n"));
console.log(`${seen.size} Pakete`);
