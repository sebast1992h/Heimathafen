import sharp from "sharp";

// App-Symbol (ein Anker auf Türkis), selbst gezeichnet, ohne Schriften. Wird einmal je Größe erzeugt.
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<rect width="512" height="512" fill="#2e9d93"/>
<g fill="none" stroke="#fff" stroke-width="30" stroke-linecap="round" stroke-linejoin="round">
<circle cx="256" cy="138" r="34"/><path d="M256 172V398"/><path d="M188 232H324"/>
<path d="M128 316c6 66 62 98 128 98s122-32 128-98"/><path d="M104 340l24-32 32 28"/><path d="M408 340l-24-32-32 28"/>
</g></svg>`;
const cache = new Map<number, Buffer>();

export async function GET(_: Request, { params }: { params: Promise<{ size: string }> }) {
  const size = Number((await params).size);
  if (![180, 192, 512].includes(size)) return new Response("Nicht gefunden", { status: 404 });
  let png = cache.get(size);
  if (!png) { png = await sharp(Buffer.from(SVG)).resize(size, size).png().toBuffer(); cache.set(size, png); }
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" } });
}
