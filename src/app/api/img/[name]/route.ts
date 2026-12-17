import type { NextRequest } from "next/server";
import { getContext } from "@/lib/auth";
import { readImage } from "@/lib/images";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ name: string }> }) {
  if (!(await getContext())) return new Response(null, { status: 401 });
  const img = readImage((await params).name);
  if (!img) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(img), { headers: { "Content-Type": "image/webp", "Cache-Control": "private, max-age=31536000, immutable" } });
}
