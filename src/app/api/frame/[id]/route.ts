import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { NextRequest } from "next/server";
import sharp from "sharp";
import { DATA_DIR } from "@/db";
import { getContext } from "@/lib/auth";
import { folderFile } from "@/lib/frame";
import { within } from "@/lib/reach";

export const dynamic = "force-dynamic";
const MAX_BYTES = 80 * 1024 * 1024;

/** Ein Bild aus dem Bilderordner, verkleinert und ohne Metadaten. Das fertige Bild wird im Datenordner zwischengespeichert. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getContext())) return new Response(null, { status: 401 });
  const file = await folderFile((await params).id);
  if (!file) return new Response(null, { status: 404 });
  try {
    const st = await within(`img:${file}`, 6000, () => fs.promises.stat(file));
    if (!st.isFile() || st.size > MAX_BYTES) return new Response(null, { status: 404 });
    const key = crypto.createHash("sha1").update(`${file}|${st.mtimeMs}|${st.size}`).digest("hex");
    const dir = path.join(DATA_DIR, "frame-cache"), cached = path.join(dir, `${key}.webp`);
    let out: Buffer;
    try { out = fs.readFileSync(cached); } catch {
      out = await sharp(await within(`read:${file}`, 15_000, () => fs.promises.readFile(file)), { failOn: "none", limitInputPixels: 100_000_000 })
        .rotate().resize({ width: 1920, height: 1200, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(cached, out);
    }
    return new Response(new Uint8Array(out), { headers: { "Content-Type": "image/webp", "Cache-Control": "private, max-age=300" } });
  } catch {
    return new Response(null, { status: 404 });
  }
}
