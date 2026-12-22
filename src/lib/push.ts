import fs from "node:fs";
import * as webpush from "web-push";
import { and, eq, gt, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { notifications, pushSubscriptions, users } from "@/db/schema";
import { decrypt, encrypt } from "./secret";
import { getSetting, setSetting } from "./settings";

/** VAPID-Schlüssel: beim ersten Gebrauch erzeugt, der private Teil verschlüsselt gespeichert. */
export function vapid(): { publicKey: string; privateKey: string } {
  const pub = getSetting("vapid_public"), priv = getSetting("vapid_private");
  if (pub && priv) return { publicKey: pub, privateKey: decrypt(priv) };
  const k = webpush.generateVAPIDKeys();
  setSetting("vapid_public", k.publicKey);
  setSetting("vapid_private", encrypt(k.privateKey));
  return k;
}

type Payload = { title: string; body: string; url: string; tag?: string };

function subject(): string {
  const a = getDb().select({ e: users.email }).from(users).where(eq(users.role, "admin")).get()?.e;
  return `mailto:${a ?? "heimathafen@example.com"}`;
}

/** Sendet an alle Geräte einer Person. Abgelaufene Geräte (404/410) werden entfernt. Rückgabe: Zahl der zugestellten Geräte. */
export async function pushToUser(userId: number, payload: Payload): Promise<number> {
  const db = getDb();
  const subs = db.select().from(pushSubscriptions).where(eq(pushSubscriptions.userId, userId)).all();
  if (!subs.length) return 0;
  const v = vapid();
  const mock = process.env.PUSH_MOCK_FILE; // nur für Tests: statt zu senden in eine Datei schreiben
  if (mock) {
    for (const s of subs) fs.appendFileSync(mock, JSON.stringify({ userId, endpoint: s.endpoint, ...payload }) + "\n");
    return subs.length;
  }
  let sent = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), {
        vapidDetails: { subject: subject(), publicKey: v.publicKey, privateKey: v.privateKey }, TTL: 3600, urgency: "high", timeout: 10_000,
      });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, s.id)).run();
      else console.error("Push fehlgeschlagen:", code ?? (e as Error).message);
    }
  }
  return sent;
}

/** Legt Benachrichtigungen an (doppelte werden ignoriert) und schickt neue als Push. */
export async function notify(items: { familyId: number; userId: number; kind: string; title: string; body: string; url: string; dedupeKey: string }[]) {
  if (!items.length) return;
  const db = getDb();
  for (const n of items) db.insert(notifications).values(n).onConflictDoNothing().run();
  await dispatchPending();
}

export async function dispatchPending() {
  const db = getDb();
  const cutoff = Date.now() - 6 * 3600_000;
  const rows = db.select().from(notifications).where(and(isNull(notifications.pushedAt), gt(notifications.createdAt, cutoff))).all();
  for (const n of rows) {
    // erst markieren, dann senden: so geht eine Meldung auch bei zwei gleichzeitigen Läufen nur einmal raus
    const r = db.update(notifications).set({ pushedAt: Date.now() }).where(and(eq(notifications.id, n.id), isNull(notifications.pushedAt))).run();
    if (r.changes !== 1) continue;
    await pushToUser(n.userId, { title: n.title, body: n.body, url: n.url, tag: n.dedupeKey });
  }
}
