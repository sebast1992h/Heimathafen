"use client";
import { useRef, useState } from "react";
import { setItemSymbol } from "@/app/meal-actions";
import { ShoppingInput } from "./ShoppingInput";
import { Sym } from "./Sym";
import { ICONS } from "@/lib/symbol-icons";
import { itemSymbol, symbolKey } from "@/lib/symbols";
import { useSafeTransition } from "@/lib/use-safe-transition";
import type { Ingredient } from "@/lib/ingredients";

/** ing = Rezeptzutat, kept = gemerkt, bought = früher dazu gekauft, own = gerade eingetippt. */
export type ShopTile = Ingredient & { on: boolean; kind: "ing" | "kept" | "bought" | "own" };

const CHOICES = [
  ...Object.keys(ICONS).map((id) => `icon:${id}`),
  ..."🍅 🧅 🧄 🥔 🥕 🥒 🫑 🥬 🥦 🍄 🌽 🥑 🍋 🍎 🍌 🍓 🍇 🥛 🧀 🥚 🧈 🥩 🍗 🥓 🌭 🐟 🍞 🥖 🍝 🍚 🥫 🫙 🧂 🫗 🌿 🍯 🥜 🍫 🍪 ☕ 🧃 🥤 🍺 🍷 🧊 🧻 🧼 🧴 🛒".split(" "),
];

/** "Was fehlt?": jede Sache eine Kachel. Lange drücken ändert das Symbol. */
export function ShoppingTiles({ tiles, onTiles, draft, onDraft, symbols, canEdit }: {
  tiles: ShopTile[]; onTiles: (t: ShopTile[]) => void; draft: string; onDraft: (v: string) => void;
  symbols: Record<string, string>; canEdit: boolean;
}) {
  const [other, setOther] = useState(tiles.length === 0);
  const [edit, setEdit] = useState<string | null>(null); // Name, dessen Symbol gewählt wird
  const [own, setOwn] = useState<Record<string, string | null>>({}); // gerade geändert, noch nicht neu geladen
  const [typed, setTyped] = useState("");
  const [error, setError] = useState("");
  const [, start] = useSafeTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const long = useRef(false);

  const chosen = { ...symbols };
  for (const [k, v] of Object.entries(own)) if (v === null) delete chosen[k]; else chosen[k] = v;

  const openEdit = (name: string) => { long.current = true; clearTimeout(timer.current); setTyped(""); setError(""); setEdit(name); };
  const press = (name: string) => {
    long.current = false;
    if (canEdit) timer.current = setTimeout(() => openEdit(name), 550);
  };
  const release = () => clearTimeout(timer.current);

  function save(symbol: string | null) {
    const name = edit!;
    start(async () => {
      const r = await setItemSymbol(name, symbol);
      if ("error" in r) return setError(r.error);
      setOwn((o) => ({ ...o, [symbolKey(name)]: symbol }));
      setEdit(null);
    });
  }

  function add(more: Ingredient[]) {
    const next = [...tiles];
    for (const m of more) {
      const i = next.findIndex((t) => t.name.toLowerCase() === m.name.toLowerCase());
      if (i >= 0) next[i] = { ...next[i], spec: m.spec || next[i].spec, on: true };
      else next.push({ ...m, on: true, kind: "own" });
    }
    onTiles(next);
  }

  if (edit !== null) {
    return (
      <div>
        <p className="lead">Symbol für „{edit}“</p>
        <div className="symgrid">
          {CHOICES.map((c) => <button type="button" key={c} onClick={() => save(c)} aria-label={c.startsWith("icon:") ? ICONS[c.slice(5)].label : c}><Sym s={c} /></button>)}
        </div>
        <div className="shoprow" style={{ marginTop: ".6rem" }}>
          <input className="search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Oder ein anderes Emoji" aria-label="Eigenes Emoji" />
          <button type="button" className="btn" disabled={!typed.trim()} onClick={() => save(typed.trim())}>Nehmen</button>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="actions">
          <button type="button" className="btn" onClick={() => setEdit(null)}>Zurück</button>
          <button type="button" className="btn" onClick={() => save(null)}>Automatisch</button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="tiles items">
        {tiles.map((t, i) => (
          <button
            type="button" key={t.name.toLowerCase()} className={`tile${t.on ? " on" : ""}`} aria-pressed={t.on}
            onPointerDown={() => press(t.name)} onPointerUp={release} onPointerLeave={release} onPointerCancel={release}
            onContextMenu={(e) => { e.preventDefault(); if (canEdit) openEdit(t.name); }}
            onClick={() => { if (long.current) return void (long.current = false); onTiles(tiles.map((x, j) => (j === i ? { ...x, on: !x.on } : x))); }}
          >
            <Sym s={itemSymbol(t.name, chosen)} />
            <span>{t.name}</span>
            {t.spec && <small>{t.spec}</small>}
          </button>
        ))}
        <button type="button" className="tile other" aria-expanded={other} onClick={() => setOther(!other)}><Sym s="➕" /><span>Anderes</span></button>
      </div>
      {other && <ShoppingInput items={[]} onItems={add} draft={draft} onDraft={onDraft} />}
      {canEdit && tiles.length > 0 && <p className="hint tilehint">Lange drücken ändert das Symbol.</p>}
    </>
  );
}
