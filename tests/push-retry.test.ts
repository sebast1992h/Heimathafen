import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "hh-push-"));
const send = vi.fn();
vi.mock("web-push", () => ({ sendNotification: (...a: unknown[]) => send(...a), generateVAPIDKeys: () => ({ publicKey: "pub", privateKey: "priv" }) }));

describe("Push-Nachrichten", () => {
  it("werden nach einem vorübergehenden Fehler später noch einmal geschickt, nach Erfolg nicht mehr", async () => {
    const { getDb } = await import("@/db");
    const s = await import("@/db/schema");
    const { notify, dispatchPending } = await import("@/lib/push");
    const db = getDb();
    const familyId = db.insert(s.families).values({ name: "T", timezone: "Europe/Berlin" }).returning().get().id;
    const userId = db.insert(s.users).values({ familyId, name: "A", role: "admin", colorKey: "blue" } as typeof s.users.$inferInsert).returning().get().id;
    db.insert(s.pushSubscriptions).values({ userId, endpoint: "https://push.example/1", p256dh: "p", auth: "a" } as typeof s.pushSubscriptions.$inferInsert).run();
    send.mockRejectedValueOnce(new Error("getaddrinfo ENOTFOUND")).mockResolvedValue({});
    await notify([{ familyId, userId, kind: "x", title: "T", body: "B", url: "/", dedupeKey: "k" }]);
    expect(send).toHaveBeenCalledTimes(1);
    await dispatchPending(); // noch innerhalb der Wartezeit
    expect(send).toHaveBeenCalledTimes(1);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 2 * 60_000);
    await dispatchPending();
    await dispatchPending();
    vi.useRealTimers();
    expect(send).toHaveBeenCalledTimes(2);
  });
});
