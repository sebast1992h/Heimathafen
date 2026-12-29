import type { NextRequest } from "next/server";
import { getContext } from "@/lib/auth";
import { readImmichPhoto } from "@/lib/immich";

export const dynamic = "force-dynamic";

/** Ein Foto aus dem Zwischenspeicher der Immich-Auswahl. Fragt Immich nicht. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ key: string }> }) {
  if (!(await getContext())) return new Response(null, { status: 401 });
  const img = readImmichPhoto((await params).key);
  if (!img) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(img), { headers: { "Content-Type": "image/webp", "Cache-Control": "private, max-age=86400" } });
}
