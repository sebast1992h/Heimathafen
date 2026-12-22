import { getContext } from "@/lib/auth";
import { subscribe } from "@/lib/live";

export const dynamic = "force-dynamic";

/** Server-Sent Events: schickt „change“, sobald sich Daten geändert haben. Nur für angemeldete Geräte. */
export async function GET(req: Request) {
  if (!(await getContext())) return new Response("Nicht angemeldet", { status: 401 });
  const enc = new TextEncoder();
  let stop = () => {};
  let beat: ReturnType<typeof setInterval> | undefined;
  const body = new ReadableStream({
    start(c) {
      const send = (s: string) => { try { c.enqueue(enc.encode(s)); } catch { stop(); } };
      send("retry: 3000\n: verbunden\n\n");
      const off = subscribe((n) => send(`event: change\ndata: ${n}\n\n`));
      beat = setInterval(() => send(": herzschlag\n\n"), 25_000);
      stop = () => { off(); if (beat) clearInterval(beat); try { c.close(); } catch { /* schon zu */ } };
      req.signal.addEventListener("abort", stop);
    },
    cancel() { stop(); },
  });
  return new Response(body, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache, no-transform", connection: "keep-alive", "x-accel-buffering": "no" } });
}
