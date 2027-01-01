import crypto from "node:crypto";
import { auditOff } from "./audit-context";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { bringAccounts, bringLinks, listItems, lists } from "@/db/schema";
import { BringAuthError, getBringList, pushBringChanges, type Change } from "./bring";
import { planSync, type RemoteItem } from "./bring-plan";
import { bringCatalog, refreshCatalog } from "./bring-catalog";
import { translator } from "./item-names";
import { explain } from "./errors";
import { categoryFor } from "./category-db";

const OP = { add: "TO_PURCHASE", complete: "TO_RECENTLY", remove: "REMOVE" } as const;
const gs = globalThis as unknown as { __hhBringBusy?: Set<number> };
const busy = (gs.__hhBringBusy ??= new Set());

/** Gleicht eine verknüpfte Liste in beide Richtungen ab. Gibt eine Fehlermeldung oder null zurück. */
export function syncLink(linkId: number): Promise<string | null> {
  return auditOff(() => runSync(linkId));
}

async function runSync(linkId: number): Promise<string | null> {
  if (busy.has(linkId)) return null; // läuft schon
  busy.add(linkId);
  const db = getDb();
  const link = db.select().from(bringLinks).where(eq(bringLinks.id, linkId)).get();
  const acc = link && db.select().from(bringAccounts).where(eq(bringAccounts.id, link.accountId)).get();
  if (!link || !acc) {
    busy.delete(linkId);
    return null;
  }
  try {
    await refreshCatalog();
    const names = translator(bringCatalog());
    const raw = await getBringList(acc, link.bringListUuid);
    const german = (i: RemoteItem) => ({ ...i, name: names.fromBring(i.name) });
    const remote = { purchase: raw.purchase.map(german), recently: raw.recently.map(german) };
    const local = db.select().from(listItems).where(eq(listItems.listId, link.listId)).all();
    const plan = planSync(local, remote.purchase, remote.recently, () => crypto.randomUUID());

    const familyId = db.select().from(lists).where(eq(lists.id, link.listId)).get()?.familyId ?? 0;
    const cats = new Map(plan.insert.map((i) => [i.bringUuid, categoryFor(familyId, i.text)]));
    await pushBringChanges(acc, link.bringListUuid, plan.push.map((p): Change => ({ itemId: names.toBring(p.name), spec: p.spec, uuid: p.uuid, operation: OP[p.kind] })));

    db.transaction((tx) => {
      for (const p of plan.push) {
        if (p.after.deleteLocal) tx.delete(listItems).where(eq(listItems.id, p.localId)).run();
        else tx.update(listItems).set({ bringUuid: p.uuid, bringState: p.after.bringState, ...(p.after.bringSpec !== undefined ? { bringSpec: p.after.bringSpec } : {}) }).where(eq(listItems.id, p.localId)).run();
      }
      for (const p of plan.patch) tx.update(listItems).set(p.set).where(eq(listItems.id, p.localId)).run();
      for (const id of plan.removeLocal) tx.delete(listItems).where(eq(listItems.id, id)).run();
      for (const i of plan.insert)
        tx.insert(listItems).values({ listId: link.listId, text: i.text, spec: i.spec, bringUuid: i.bringUuid, bringState: "purchase", bringSpec: i.spec, category: cats.get(i.bringUuid) ?? null }).run();
      tx.update(bringLinks).set({ lastSyncedAt: Date.now(), lastError: null }).where(eq(bringLinks.id, linkId)).run();
      tx.update(bringAccounts).set({ status: "ok", lastError: null }).where(eq(bringAccounts.id, acc.id)).run();
    });
    return null;
  } catch (e) {
    const msg = explain(e, "Bring!");
    db.update(bringLinks).set({ lastError: msg }).where(eq(bringLinks.id, linkId)).run();
    if (e instanceof BringAuthError) tried.set(acc.id, Date.now());
    if (e instanceof BringAuthError) db.update(bringAccounts).set({ status: "error", lastError: msg }).where(eq(bringAccounts.id, acc.id)).run();
    return msg;
  } finally {
    busy.delete(linkId);
  }
}

/** Nach einer Änderung in Heimathafen: im Hintergrund an Bring! senden. */
export function syncListSoon(listId: number) {
  const link = getDb().select().from(bringLinks).where(eq(bringLinks.listId, listId)).get();
  if (link && !paused(link.accountId)) void syncLink(link.id);
}

// Lehnt Bring! die Anmeldung ab, wird im Hintergrund nur noch stündlich probiert: sonst droht eine Kontosperre.
const RETRY_AUTH = 3_600_000;
const ga = globalThis as unknown as { __hhBringTried?: Map<number, number> };
const tried = (ga.__hhBringTried ??= new Map());
function paused(accountId: number): boolean {
  const acc = getDb().select().from(bringAccounts).where(eq(bringAccounts.id, accountId)).get();
  return acc?.status === "error" && Date.now() - (tried.get(accountId) ?? 0) < RETRY_AUTH;
}

export async function syncAllBring() {
  for (const l of getDb().select().from(bringLinks).all()) if (!paused(l.accountId)) await syncLink(l.id);
}
