import fs from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { getDb } from "@/db";
import { petDocs } from "@/db/schema";
import { getContext } from "@/lib/auth";
import { getPet, petDocDir } from "@/lib/pets";

export const dynamic = "force-dynamic";

/** Tierdokumente (Impfpass usw.): nur für angemeldete, entsperrte Eltern. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getContext();
  if (!ctx) return new Response(null, { status: 401 });
  if (!ctx.canEdit) return new Response(null, { status: 403 });
  const d = getDb().select().from(petDocs).where(eq(petDocs.id, Number((await params).id))).get();
  if (!d || !getPet(ctx.family.id, d.petId) || !/^[a-f0-9]{24}\.(jpg|png|webp|pdf)$/.test(d.file)) return new Response(null, { status: 404 });
  try {
    const buf = fs.readFileSync(/*turbopackIgnore: true*/ path.join(petDocDir(), d.file));
    return new Response(new Uint8Array(buf), { headers: { "Content-Type": d.mime, "Content-Disposition": `inline; filename="${d.file}"`, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store", "Content-Security-Policy": "sandbox; default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'" } });
  } catch {
    return new Response(null, { status: 404 });
  }
}
