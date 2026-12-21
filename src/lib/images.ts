import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { DATA_DIR } from "@/db";

const dir = () => path.join(DATA_DIR, "images");
const NAME = /^[a-f0-9]{24}\.webp$/;
export const isImageName = (n: string) => NAME.test(n);

/** Verkleinert ein Bild (höchstens 640 px) und speichert es als WebP im Datenordner. Gibt den Dateinamen zurück. */
export async function storeImage(input: Buffer): Promise<string> {
  const out = await sharp(input, { failOn: "none", limitInputPixels: 40_000_000 })
    .rotate()
    .resize({ width: 640, height: 640, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();
  const name = `${crypto.createHash("sha256").update(out).digest("hex").slice(0, 24)}.webp`;
  fs.mkdirSync(dir(), { recursive: true });
  fs.writeFileSync(path.join(dir(), name), out);
  return name;
}

/** Profilfoto: quadratisch zugeschnitten (256 px). */
export async function storeAvatar(input: Buffer): Promise<string> {
  const out = await sharp(input, { failOn: "none", limitInputPixels: 40_000_000 })
    .rotate()
    .resize({ width: 256, height: 256, fit: "cover", position: "attention" })
    .webp({ quality: 82 })
    .toBuffer();
  const name = `${crypto.createHash("sha256").update(out).digest("hex").slice(0, 24)}.webp`;
  fs.mkdirSync(dir(), { recursive: true });
  fs.writeFileSync(path.join(dir(), name), out);
  return name;
}

/** Foto für den Fotorahmen: höchstens 1920 × 1200 px, Ausrichtung übernommen, alle Metadaten (auch Ortsangaben) entfernt. */
export async function storeFramePhoto(input: Buffer): Promise<string> {
  const out = await sharp(input, { failOn: "none", limitInputPixels: 80_000_000 })
    .rotate()
    .resize({ width: 1920, height: 1200, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer(); // sharp schreibt ohne ausdrückliche Anweisung keine EXIF-Daten
  const name = `${crypto.createHash("sha256").update(out).digest("hex").slice(0, 24)}.webp`;
  fs.mkdirSync(dir(), { recursive: true });
  fs.writeFileSync(path.join(dir(), name), out);
  return name;
}

export function removeImage(name: string): void {
  if (!NAME.test(name)) return;
  try { fs.unlinkSync(path.join(dir(), name)); } catch { /* schon weg */ }
}

export function readImage(name: string): Buffer | null {
  if (!NAME.test(name)) return null;
  try {
    return fs.readFileSync(path.join(dir(), name));
  } catch {
    return null;
  }
}
