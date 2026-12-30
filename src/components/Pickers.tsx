"use client";
import { useState } from "react";
import { Avatar } from "./Avatar";
import { COLOR_KEYS, PALETTE, colorVars } from "@/lib/colors";
import type { Person } from "@/lib/types";

const EMOJIS = [
  "📅", "🎂", "🦷", "⚽", "🎹", "🏊", "📚", "✏️", "🧹", "🍽️", "🧺", "🛏️", "🪥", "👕", "🎒", "🍳", "🛒", "🐱", "🐶", "🌱",
  "🚗", "🏠", "💊", "🎮", "🎨", "🎵", "🏃", "🧘", "☕", "🍕", "🛁", "🗑️", "📞", "✈️", "🎁", "🏥", "🥐", "🍎", "🧸", "📝",
  "🍦", "🎬", "📱", "🚲", "⭐", "🏆", "💎", "🎢",
];

/** `first`: passende Symbole für den Bereich, stehen vor der allgemeinen Auswahl. */
export function EmojiPicker({ name, defaultValue = "", allowNone = false, noneText = "Aa", first = [], inline = false, onPick }: { name: string; defaultValue?: string; allowNone?: boolean; noneText?: string; first?: string[]; inline?: boolean; onPick?: (emoji: string) => void }) {
  const [v, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(inline); // die lange Auswahl erst auf Wunsch; inline: der Aufrufer klappt selbst
  const setV = (e: string) => { setValue(e); onPick?.(e); if (!inline) setOpen(false); };
  if (!open) return (
    <div className="emojipick">
      <input type="hidden" name={name} value={v} />
      <span className="emojinow" aria-hidden>{v || noneText}</span>
      <button type="button" className="btn small" aria-expanded={false} onClick={() => setOpen(true)}>Symbol wählen</button>
    </div>
  );
  return (
    <div className="emojis">
      <input type="hidden" name={name} value={v} />
      {allowNone && (
        <button type="button" className={!v ? "sel" : ""} onClick={() => setV("")} title={noneText === "Aa" ? "Initiale" : "Ohne Symbol"}>{noneText}</button>
      )}
      {[...new Set([...(defaultValue && first.length ? [defaultValue] : []), ...first, ...EMOJIS])].map((e) => (
        <button type="button" key={e} className={v === e ? "sel" : ""} onClick={() => setV(e)}>{e}</button>
      ))}
    </div>
  );
}

export function PersonPicker({
  name, people, defaultValue = "", noneLabel,
}: { name: string; people: Person[]; defaultValue?: string; noneLabel?: string }) {
  return (
    <div className="chips">
      {noneLabel !== undefined && (
        <label className="opt" style={colorVars("grey")}>
          <input type="radio" name={name} value="" defaultChecked={defaultValue === ""} />
          <Avatar p={{ name: "F", colorKey: "grey", emoji: "👪" }} size="sm" />
          {noneLabel}
        </label>
      )}
      {people.map((p) => (
        <label className="opt" key={p.id} style={colorVars(p.colorKey)}>
          <input type="radio" name={name} value={p.id} defaultChecked={defaultValue === String(p.id)} required={noneLabel === undefined} />
          <Avatar p={p} size="sm" />
          {p.name}
        </label>
      ))}
    </div>
  );
}

/** Mehrere Personen oder „Allgemein“ (leerer Wert), von außen gesteuert. */
export function PersonChoice({ name, people, value, onToggle, noneLabel }: { name: string; people: Person[]; value: string[]; onToggle: (id: string) => void; noneLabel: string }) {
  return (
    <div className="chips">
      {[{ id: "", p: { name: "F", colorKey: "grey", emoji: "👪" } as Parameters<typeof Avatar>[0]["p"], label: noneLabel }, ...people.map((p) => ({ id: String(p.id), p, label: p.name }))].map((o) => (
        <label className="opt" key={o.id} style={colorVars(o.p.colorKey)}>
          <input type="checkbox" name={name} value={o.id} checked={value.includes(o.id)} onChange={() => onToggle(o.id)} />
          <Avatar p={o.p} size="sm" />
          {o.label}
        </label>
      ))}
    </div>
  );
}

/** Mehrere Personen wählbar. Nichts gewählt bedeutet: ganze Familie. */
export function PersonMulti({ name, people, defaultValue = "" }: { name: string; people: Person[]; defaultValue?: string }) {
  const selected = defaultValue.split(",").filter(Boolean);
  return (
    <div className="chips">
      {people.map((p) => (
        <label className="opt" key={p.id} style={colorVars(p.colorKey)}>
          <input type="checkbox" name={name} value={p.id} defaultChecked={selected.includes(String(p.id))} />
          <Avatar p={p} size="sm" />
          {p.name}
        </label>
      ))}
    </div>
  );
}

/** Punkte: schnelle Auswahl plus freie Eingabe. */
export function PointsInput({ name, defaultValue = 1, onChange }: { name: string; defaultValue?: number; onChange?: (n: number) => void }) {
  const [v, setValue] = useState(String(defaultValue));
  const setV = (s: string) => { setValue(s); onChange?.(Number(s) || 0); };
  return (
    <div className="pts">
      <div className="chips">
        {[1, 2, 3, 5, 10, 20].map((n) => (
          <button type="button" key={n} className={`opt${v === String(n) ? " on" : ""}`} onClick={() => setV(String(n))}>{n}</button>
        ))}
      </div>
      <input type="number" name={name} min={0} max={100} value={v} onChange={(e) => setV(e.target.value)} aria-label="Punkte" />
    </div>
  );
}

/** Geschätzte Dauer in Minuten: Schnellwahl plus freie Eingabe, leer = keine Angabe. */
export function MinutesInput({ name, defaultValue = null, onChange }: { name: string; defaultValue?: number | null; onChange?: (n: number | null) => void }) {
  const [v, setValue] = useState(defaultValue ? String(defaultValue) : "");
  const setV = (s: string) => { setValue(s); onChange?.(Number(s) || null); };
  const quick: [number, string][] = [[5, "5 Min"], [15, "15 Min"], [30, "30 Min"], [60, "1 Std"], [120, "2 Std"]];
  return (
    <div className="pts">
      <div className="chips">
        {quick.map(([n, l]) => (
          <button type="button" key={n} className={`opt${v === String(n) ? " on" : ""}`} onClick={() => setV(v === String(n) ? "" : String(n))}>{l}</button>
        ))}
      </div>
      <input type="number" name={name} min={1} max={1440} value={v} placeholder="Min" onChange={(e) => setV(e.target.value)} aria-label="Geschätzte Minuten" />
    </div>
  );
}

export function ColorPicker({ name, defaultValue = "teal" }: { name: string; defaultValue?: string }) {
  return (
    <div className="chips">
      {COLOR_KEYS.map((k) => (
        <label className="swatch" key={k} title={PALETTE[k].label} style={colorVars(k)}>
          <input type="radio" name={name} value={k} defaultChecked={defaultValue === k} />
          <span />
        </label>
      ))}
    </div>
  );
}
