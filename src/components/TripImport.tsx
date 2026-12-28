"use client";
import { useMemo, useState } from "react";
import { useSafeTransition } from "@/lib/use-safe-transition";
import { readImport, runImport, type ImportPreview } from "@/app/trip-gear-actions";
import { SPECIES } from "@/lib/pet-core";
import { planImport } from "@/lib/trip-import";
import { useModalClose } from "./Modal";
import type { GearOpts } from "./TripGearParts";

const n = (x: number, one: string, many: string) => `${x} ${x === 1 ? one : many}`;

/** Einträge aus dem alten Tool übernehmen: Datei wählen, Zuordnung prüfen, übernehmen. */
export function TripImport({ opts }: { opts: GearOpts }) {
  const close = useModalClose();
  const [raw, setRaw] = useState("");
  const [pre, setPre] = useState<ImportPreview | null>(null);
  const [replace, setReplace] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<number | null>(null);
  const [busy, start] = useSafeTransition();

  const pick = (f: File | undefined) => {
    if (!f) return;
    setErr("");
    start(async () => {
      const t = await f.text().catch(() => "");
      const r = await readImport(t);
      if ("error" in r) { setPre(null); setErr(r.error); return; }
      setRaw(t);
      setPre(r.preview);
    });
  };
  const map = useMemo(() => {
    const m = (l: { id: number; to: number | null }[]) => Object.fromEntries(l.map((x) => [x.id, x.to ?? 0]));
    return pre ? { types: m(pre.types), cats: m(pre.cats), persons: m(pre.persons) } : null;
  }, [pre]);
  const plan = useMemo(() => (pre && map ? planImport(pre, map, pre.existing, replace) : null), [pre, map, replace]);
  const conflicts = useMemo(() => (pre && map ? planImport(pre, map, pre.existing, false).kept : 0), [pre, map]);

  if (done !== null)
    return (
      <>
        <p className="lead">{done === 0 ? "Alles war schon da, es wurde nichts geändert." : `${n(done, "Eintrag", "Einträge")} übernommen.`}</p>
        {done > 0 && <p className="hint">Tipp: Ordne Dinge wie Zahnbürste oder Ladekabel noch „Kurz vor Abfahrt“ zu und hake bei Kleidung „Nur bei Reisen mit Übernachtung“ an.</p>}
        <div className="actions"><button type="button" className="btn primary" onClick={close}>Fertig</button></div>
      </>
    );
  if (!pre || !plan || !map)
    return (
      <>
        <ol className="importhow">
          <li>Öffne im Browser die Adresse deines alten Tools mit <code>/api/master-items</code> am Ende, zum Beispiel <code>http://mein-server:8090/api/master-items</code></li>
          <li>Speichere die Seite als Datei (Strg+S oder Rechtsklick → Speichern unter).</li>
          <li>Wähle die Datei hier aus. Danach prüfst du die Zuordnung, vorher wird nichts gespeichert.</li>
        </ol>
        <input type="file" accept=".json,.txt,application/json,text/plain" aria-label="Datei wählen" disabled={busy} onChange={(e) => pick(e.target.files?.[0])} />
        {busy && <p className="hint">Einen Moment …</p>}
        {err && <p className="form-error" role="alert">{err}</p>}
      </>
    );

  const missing = pre.persons.filter((p) => p.to === null);
  const set = (key: "types" | "cats" | "persons", id: number, v: string) =>
    setPre({ ...pre, [key]: (pre[key] as { id: number; name: string; to: number | null }[]).map((x) => (x.id === id ? { ...x, to: v === "" ? null : Number(v) } : x)) } as ImportPreview);
  const table = (label: string, key: "types" | "cats" | "persons", options: { id: number; name: string; emoji?: string | null }[], zero: string, extra?: React.ReactNode) => {
    const rows = pre[key] as { id: number; name: string; to: number | null }[];
    return rows.length > 0 && (
      <fieldset className="importmap">
        <legend className="lbl">{label}</legend>
        {rows.map((r) => (
          <label key={r.id}>
            <span>{r.name}</span><span className="hint" aria-hidden>→</span>
            <select value={r.to ?? ""} onChange={(e) => set(key, r.id, e.target.value)} className={r.to === null ? "todo" : undefined}>
              {key === "persons" && <option value="">Bitte wählen …</option>}
              {options.map((o) => <option key={o.id} value={o.id}>{o.emoji ?? ""} {o.name}</option>)}
              {extra}
              <option value={0}>{zero}</option>
            </select>
          </label>
        ))}
      </fieldset>
    );
  };
  return (
    <>
      <p className="lead">Datei gelesen: <b>{n(pre.total, "Eintrag", "Einträge")}</b>, {n(pre.cats.length, "Kategorie", "Kategorien")}, {n(pre.types.length, "Urlaubsart", "Urlaubsarten")}, {n(pre.persons.length, "Person", "Personen")}.</p>
      {table(opts.pets.length ? "Personen und Tiere" : "Personen", "persons", opts.people, "Nicht übernehmen", opts.pets.length > 0 && (
        <optgroup label="Haustiere">
          {opts.pets.map((p) => <option key={p.id} value={-p.id}>{SPECIES[p.species]?.emoji ?? "🐾"} {p.name}</option>)}
        </optgroup>
      ))}
      {table("Urlaubsarten", "types", opts.types, "+ Neu anlegen")}
      {table("Kategorien", "cats", opts.cats, "+ Neu anlegen")}
      {conflicts > 0 && (
        <fieldset className="ask">
          <legend>{conflicts === 1 ? "1 Eintrag gibt es schon" : `${conflicts} Einträge gibt es schon`}</legend>
          <div className="chips">
            <label className="opt"><input type="radio" name="conflict" checked={!replace} onChange={() => setReplace(false)} />Vorhandene behalten</label>
            <label className="opt"><input type="radio" name="conflict" checked={replace} onChange={() => setReplace(true)} />Durch Import ersetzen</label>
          </div>
        </fieldset>
      )}
      <p className="hint">
        {plan.already > 0 && (plan.already === 1 ? "1 Eintrag wurde schon früher importiert und bleibt unverändert. " : `${plan.already} Einträge wurden schon früher importiert und bleiben unverändert. `)}
        {plan.noPerson > 0 && missing.length === 0 && `${n(plan.noPerson, "Eintrag entfällt", "Einträge entfallen")}, weil die Person nicht übernommen wird. `}
        Ohne Urlaubsart wird ein Eintrag zur Grundausstattung.
      </p>
      {err && <p className="form-error" role="alert">{err}</p>}
      <div className="actions">
        <button type="button" className="btn" onClick={() => { setPre(null); setErr(""); }}>Andere Datei</button>
        <button type="button" className="btn primary" disabled={busy || missing.length > 0}
          onClick={() => start(async () => { const r = await runImport(raw, map, replace); if ("error" in r) setErr(r.error); else setDone(r.added); })}>
          {missing.length ? "Bitte Personen zuordnen" : busy ? "Einen Moment …" : plan.insert.length ? `${n(plan.insert.length, "Eintrag", "Einträge")} übernehmen` : "Nichts Neues"}
        </button>
      </div>
    </>
  );
}
