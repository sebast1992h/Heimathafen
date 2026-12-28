"use client";
import { useEffect, useState } from "react";
import { shoppingSuggestions } from "@/app/meal-actions";
import type { Ingredient } from "@/lib/ingredients";
import { mergeItems, parseItem, parseLine } from "@/lib/shopping-line";

const LAST = /^(.*(?:\n|;|(?<!\d),|,(?!\d)))?\s*([^]*)$/;

/**
 * Ein Feld für beides: eine Sache tippen und antippen, oder alles in eine Zeile ("Nudeln, 500 g Hack").
 * `draft` ist der noch nicht übernommene Text; der Aufrufer zählt ihn beim Speichern mit.
 */
export function ShoppingInput({ items, onItems, draft, onDraft }: {
  items: Ingredient[]; onItems: (v: Ingredient[]) => void; draft: string; onDraft: (v: string) => void;
}) {
  const [names, setNames] = useState<string[]>([]);
  useEffect(() => { shoppingSuggestions().then(setNames).catch(() => {}); }, []);

  const [, before = "", last = ""] = draft.match(LAST) ?? [];
  const typed = parseItem(last);
  const q = typed.name.toLowerCase();
  const have = new Set(items.map((i) => i.name.toLowerCase()));
  const hits = q.length < 2 ? [] : names
    .filter((n) => n.toLowerCase().includes(q) && n.toLowerCase() !== q && !have.has(n.toLowerCase()))
    .sort((a, b) => Number(!a.toLowerCase().startsWith(q)) - Number(!b.toLowerCase().startsWith(q)))
    .slice(0, 5);

  const commit = () => { onItems(mergeItems(items, parseLine(draft))); onDraft(""); };
  const take = (name: string) => { onItems(mergeItems(items, [...parseLine(before), { name, spec: typed.spec }])); onDraft(""); };

  return (
    <div className="shopin">
      {items.length > 0 && (
        <ul className="shopchips">
          {items.map((it) => (
            <li key={it.name}>
              <span>{it.name}{it.spec && <small> · {it.spec}</small>}</span>
              <button type="button" onClick={() => onItems(items.filter((x) => x !== it))} aria-label={`${it.name} entfernen`}>✕</button>
            </li>
          ))}
        </ul>
      )}
      <div className="shoprow">
        <input
          className="search" value={draft} onChange={(e) => onDraft(e.target.value)} autoComplete="off" enterKeyHint="done"
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(); } }}
          placeholder="z. B. Nudeln, 500 g Hackfleisch" aria-label="Sachen für die Einkaufsliste"
        />
        <button type="button" className="btn" onClick={commit} disabled={!draft.trim()} aria-label="Übernehmen">+</button>
      </div>
      {hits.length > 0 && (
        <div className="shophits">
          {hits.map((n) => <button type="button" key={n} className="btn small" onClick={() => take(n)}>{n}</button>)}
        </div>
      )}
    </div>
  );
}
