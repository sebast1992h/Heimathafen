"use client";
import { useRef, useState } from "react";
import { useSafeTransition } from "@/lib/use-safe-transition";
import { useRouter } from "next/navigation";
import { archiveTrip, deleteTrip, reviewTrip, type ReviewInput } from "@/app/trip-actions";
import { ActionButton } from "./ActionForm";
import { Field } from "./Forms";
import { useModalClose } from "./Modal";
import type { Meta } from "./TripGearParts";
import type { OwnerView } from "./TripParts";

export type ReviewItem = { id: number; name: string; owner: string; gearId: number | null; unused: boolean };
type Missing = ReviewInput["add"][number] & { on: boolean };

/** Rückblick nach der Reise. `drops` nennt je Vorlagen-Eintrag, was „weglassen“ bedeuten würde. Vorlagen ändern sich nur bei gesetztem Haken. */
export function TripReview({ tripId, items, owners, drops, types }: { tripId: number; items: ReviewItem[]; owners: OwnerView[]; drops: Record<number, string>; types: Meta[] }) {
  const close = useModalClose();
  const [unused, setUnused] = useState(() => new Set(items.filter((i) => i.unused).map((i) => i.id)));
  const [drop, setDrop] = useState<number[]>([]);
  const [missing, setMissing] = useState<Missing[]>([]);
  const [err, setErr] = useState("");
  const [busy, start] = useSafeTransition();
  const ref = useRef<HTMLInputElement>(null);
  const toggle = (id: number) => setUnused((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });
  // Zur Vorlage nur fragen, wenn es niemand gebraucht hat
  const gears = [...new Set(items.map((i) => i.gearId).filter((g) => g !== null))]
    .filter((g) => drops[g] && items.every((i) => i.gearId !== g || unused.has(i.id))).map((g) => ({ id: g, name: items.find((i) => i.gearId === g)!.name }));
  const add = (list: Missing[]) => {
    const name = ref.current?.value.trim() ?? "";
    if (!name) return list;
    ref.current!.value = "";
    return [...list, { name, scope: "once" as const, typeId: types[0]?.id ?? 0, on: true }];
  };
  const edit = (i: number, v: Partial<Missing>) => setMissing((l) => l.map((m, k) => (k === i ? { ...m, ...v } : m)));
  const send = (d: ReviewInput) => start(async () => {
    setErr("");
    const r = await reviewTrip(tripId, d);
    if ("error" in r) setErr(r.error); else close();
  });
  return (
    <form onSubmit={(e) => {
      e.preventDefault();
      const all = add(missing); // auch, was noch im Feld steht
      setMissing(all);
      send({ unused: [...unused], drop: drop.filter((g) => gears.some((x) => x.id === g)), add: all.filter((m) => m.on).map(({ name, scope, typeId }) => ({ name, scope, typeId })) });
    }}>
      <p className="lead">Dauert eine Minute und macht die nächste Packliste besser.</p>
      <Field label="Was wurde nicht gebraucht? Antippen." as="div">
        {owners.map((o) => {
          const l = items.filter((i) => i.owner === o.key), n = l.filter((i) => unused.has(i.id)).length;
          return l.length > 0 && (
            <details className="trev" key={o.key} open={o.key === ""} data-review={o.p.name}>
              <summary>{o.p.emoji} {o.p.name}{n > 0 && <span className="cnt">{n}</span>}</summary>
              <div className="chips">{l.map((i) => <button type="button" key={i.id} className={`opt${unused.has(i.id) ? " on" : ""}`} aria-pressed={unused.has(i.id)} onClick={() => toggle(i.id)}>{i.name}</button>)}</div>
            </details>
          );
        })}
      </Field>
      <Field label="Was hat gefehlt?" as="div">
        <div className="placerow">
          <input ref={ref} maxLength={80} aria-label="Was hat gefehlt?" autoComplete="off" placeholder="z. B. Wäscheleine" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); setMissing(add(missing)); } }} />
          <button type="button" className="btn" onClick={() => setMissing(add(missing))}>Merken</button>
        </div>
      </Field>
      {(gears.length > 0 || missing.length > 0) && (
        <fieldset className="ask trevask">
          <legend>Vorlagen anpassen</legend>
          {missing.map((m, i) => (
            <div className="trevadd" key={i} data-missing={m.name}>
              <label><input type="checkbox" checked={m.on} onChange={() => edit(i, { on: !m.on })} /> <span>{m.name} aufnehmen</span></label>
              <select aria-label={`${m.name}: für wen`} value={m.scope} disabled={!m.on} onChange={(e) => edit(i, { scope: e.target.value as Missing["scope"] })}><option value="once">einmal für alle</option><option value="each">für jede Person</option></select>
              <select aria-label={`${m.name}: bei welcher Reiseart`} value={m.typeId} disabled={!m.on} onChange={(e) => edit(i, { typeId: Number(e.target.value) })}>{types.map((t) => <option key={t.id} value={t.id}>bei „{t.name}“</option>)}<option value={0}>immer dabei</option></select>
            </div>
          ))}
          {gears.map((g) => (
            <label key={g.id} data-drop={g.name}><input type="checkbox" checked={drop.includes(g.id)} onChange={() => setDrop((d) => (d.includes(g.id) ? d.filter((x) => x !== g.id) : [...d, g.id]))} /> <span>{g.name} {drops[g.id]}</span></label>
          ))}
        </fieldset>
      )}
      {err && <p className="form-error" role="alert">{err}</p>}
      <div className="actions">
        <button type="button" className="btn" disabled={busy} onClick={() => send({ unused: [], drop: [], add: [] })}>Überspringen</button>
        <button className="btn primary" disabled={busy}>{busy ? "Einen Moment …" : "Speichern und archivieren"}</button>
      </div>
    </form>
  );
}

export function ArchiveButtons({ tripId, title, restorable }: { tripId: number; title: string; restorable: boolean }) {
  const router = useRouter();
  return (
    <>
      {restorable && <ActionButton action={() => archiveTrip(tripId, false)} className="btn small" keepOpen>Wiederherstellen</ActionButton>}
      <ActionButton action={async () => { const r = await deleteTrip(tripId); if ("ok" in r) router.push("/listen/packen"); return r; }} className="btn danger small" keepOpen confirm={`Packliste „${title}“ mit allen Einträgen löschen?`}>Löschen</ActionButton>
    </>
  );
}
