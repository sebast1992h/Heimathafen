import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { bringLinks, listItems, lists } from "@/db/schema";
import { syncListSoon } from "./bring-sync";
import { itemKey } from "./item-names";
import { newItem } from "./list-item";

/** Die Einkaufsliste: die mit Bring! verbundene, sonst „Einkauf“, sonst die erste sichtbare. Fehlt jede Liste, wird eine angelegt. */
export function shoppingList(familyId: number): { id: number } {
  const db = getDb();
  const all = db.select().from(lists).where(and(eq(lists.familyId, familyId), eq(lists.active, true), eq(lists.hidden, false))).all();
  const linked = new Set(db.select({ l: bringLinks.listId }).from(bringLinks).all().map((r) => r.l));
  return all.find((l) => linked.has(l.id)) ?? all.find((l) => /einkauf/i.test(l.title)) ?? all[0]
    ?? db.insert(lists).values({ familyId, title: "Einkauf", emoji: "🛒" }).returning().get();
}

/** Setzt etwas auf die Einkaufsliste. Steht es dort schon offen, wird nur die Angabe ergänzt. Gibt die Nummer des Listeneintrags zurück. */
export function putOnShoppingList(familyId: number, name: string, spec = ""): number {
  const db = getDb(), target = shoppingList(familyId), item = newItem(familyId, name, spec);
  const key = itemKey(item.text, item.spec);
  spec = item.spec;
  const dup = db.select().from(listItems).where(and(eq(listItems.listId, target.id), eq(listItems.deleted, false), eq(listItems.checked, false))).all()
    .find((i) => itemKey(i.text, i.spec) === key);
  if (dup) {
    const parts = dup.spec.split(", ").filter(Boolean);
    if (!spec || parts.includes(spec)) return dup.id;
    db.update(listItems).set({ spec: [...parts, spec].join(", ").slice(0, 40) }).where(eq(listItems.id, dup.id)).run();
    syncListSoon(target.id);
    return dup.id;
  }
  const id = db.insert(listItems).values({ listId: target.id, ...item }).returning().get().id;
  syncListSoon(target.id);
  return id;
}
