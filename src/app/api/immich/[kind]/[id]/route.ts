import type { NextRequest } from "next/server";
import { getContext } from "@/lib/auth";
import { immichConfig, immichCover } from "@/lib/immich";
import { isUuid } from "@/lib/immich-core";

export const dynamic = "force-dynamic";

/** Titelbild eines Albums oder Gesicht einer Person für die Auswahl in der Verwaltung, nur für entsperrte Eltern. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ kind: string; id: string }> }) {
  if (!(await getContext())?.canEdit) return new Response(null, { status: 401 });
  const { kind, id } = await params, c = immichConfig();
  if (!c || !isUuid(id) || (kind !== "album" && kind !== "person")) return new Response(null, { status: 404 });
  try {
    const img = await immichCover(c, kind, id);
    if (!img) return new Response(null, { status: 404 });
    return new Response(new Uint8Array(img), { headers: { "Content-Type": "image/webp", "Cache-Control": "private, max-age=600" } });
  } catch {
    return new Response(null, { status: 404 });
  }
}
