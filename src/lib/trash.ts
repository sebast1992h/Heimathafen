import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "@/db";

// Gelöschte Bilder und Dokumente bleiben, solange der Verlauf sie zurückholen kann.
export type FileKind = "images" | "pet-docs";
const live = (k: FileKind, n: string) => path.join(DATA_DIR, k, path.basename(n));
const bin = (k: FileKind, n: string) => path.join(DATA_DIR, "trash", k, path.basename(n));

export function trashFile(kind: FileKind, name: string) {
  try {
    fs.mkdirSync(/*turbopackIgnore: true*/ path.dirname(bin(kind, name)), { recursive: true });
    fs.renameSync(/*turbopackIgnore: true*/ live(kind, name), bin(kind, name));
    const now = new Date();
    fs.utimesSync(/*turbopackIgnore: true*/ bin(kind, name), now, now); // Frist zählt ab dem Löschen
  } catch { /* schon weg */ }
}
export function untrashFile(kind: FileKind, name: string) {
  if (fs.existsSync(/*turbopackIgnore: true*/ live(kind, name))) return;
  try {
    fs.mkdirSync(/*turbopackIgnore: true*/ path.dirname(live(kind, name)), { recursive: true });
    fs.renameSync(/*turbopackIgnore: true*/ bin(kind, name), live(kind, name));
  } catch { /* nicht mehr im Papierkorb */ }
}
/** Endgültig löschen, was vor `before` in den Papierkorb kam. */
export function purgeTrash(before: number) {
  for (const kind of ["images", "pet-docs"] as const) {
    const dir = path.join(DATA_DIR, "trash", kind);
    if (!fs.existsSync(/*turbopackIgnore: true*/ dir)) continue;
    for (const n of fs.readdirSync(/*turbopackIgnore: true*/ dir)) {
      const f = path.join(dir, n);
      if (fs.statSync(/*turbopackIgnore: true*/ f).mtimeMs <= before) fs.rmSync(/*turbopackIgnore: true*/ f, { force: true });
    }
  }
}
