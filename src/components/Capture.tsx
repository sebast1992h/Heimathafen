"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { useSafeTransition } from "@/lib/use-safe-transition";
import { aiAnalyze, applyCapture, applyGoogleCapture } from "@/app/ai-actions";
import { KINDS, type Item, type Kind } from "@/lib/ai-core";
import { Field } from "./Forms";
import { useWriteTargets } from "./TargetsContext";

type Person = { id: number; name: string; inSchool: boolean };
type Row = Item & { on: boolean; key: number };
type Box = { x: number; y: number; w: number; h: number };
const DAYS = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
const MAX_SIDE = 2000;

/** Foto im Browser verkleinern und auf den gewählten Ausschnitt zuschneiden. Nur dieses Ergebnis wird gesendet. */
async function cut(src: HTMLImageElement, box: Box | null): Promise<Blob | null> {
  const W = src.naturalWidth, H = src.naturalHeight, b = box ?? { x: 0, y: 0, w: 1, h: 1 };
  const w = Math.max(1, b.w * W), h = Math.max(1, b.h * H), f = Math.min(1, MAX_SIDE / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.round(w * f); c.height = Math.round(h * f);
  c.getContext("2d")?.drawImage(src, b.x * W, b.y * H, w, h, 0, 0, c.width, c.height);
  return new Promise((r) => c.toBlob(r, "image/jpeg", 0.85));
}

export function Capture({ people, provider }: { people: Person[]; provider: string }) {
  const [kind, setKind] = useState<Kind>("post");
  const pupils = people.filter((p) => p.inSchool);
  const [pupil, setPupil] = useState(pupils[0]?.id ?? 0);
  const [text, setText] = useState("");
  const [file, setFile] = useState<{ name: string; url: string | null; raw: File } | null>(null);
  const [box, setBox] = useState<Box | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState<number | null>(null);
  const [usd, setUsd] = useState(0);
  const [busy, start] = useSafeTransition();
  const { targets, defaultTarget } = useWriteTargets();
  const [target, setTarget] = useState(defaultTarget);
  const [inGoogle, setInGoogle] = useState(0);
  const img = useRef<HTMLImageElement>(null), from = useRef<{ x: number; y: number } | null>(null), picker = useRef<HTMLInputElement>(null);

  const reset = () => {
    if (file?.url) URL.revokeObjectURL(file.url);
    setFile(null); setBox(null); setRows(null); setError(""); setDone(null); setText(""); setInGoogle(0); setTarget(defaultTarget);
    if (picker.current) picker.current.value = "";
  };
  const pick = (f: File | undefined) => {
    if (file?.url) URL.revokeObjectURL(file.url);
    setBox(null); setError("");
    setFile(f ? { name: f.name, raw: f, url: f.type === "application/pdf" ? null : URL.createObjectURL(f) } : null);
  };
  const point = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect(), clamp = (v: number) => Math.min(1, Math.max(0, v));
    return { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) };
  };

  const send = () => start(async () => {
    setError("");
    const fd = new FormData();
    fd.set("kind", kind); fd.set("text", text); fd.set("personId", String(pupil));
    if (file) {
      // Kann der Browser das Format nicht darstellen (z. B. HEIC außerhalb von Safari), geht die Datei unverändert an den Server
      const blob = file.url && img.current?.naturalWidth ? await cut(img.current, box) : null;
      if (blob) fd.set("file", blob, "foto.jpg");
      else if (file.raw.size > 5 * 1024 * 1024) { setError("Die Datei ist größer als 5 MB."); return; }
      else fd.set("file", file.raw);
    }
    const r = await aiAnalyze(fd).catch(() => ({ error: "Die Verbindung ist abgebrochen. Bitte noch einmal versuchen." }));
    if ("error" in r) { setError(r.error); return; }
    setUsd(r.usd);
    setRows(r.items.map((i, n) => ({ ...i, key: n, on: !i.dup })));
  });

  if (done !== null)
    return (
      <div className="capture">
        <p className="lead">{done === 1 ? "1 Eintrag übernommen." : `${done} Einträge übernommen.`} {done > inGoogle && <>Im <Link href="/verwaltung?tab=verlauf">Verlauf</Link> kannst du {inGoogle ? "alles außer den Google-Terminen" : "das"} zurücknehmen.</>}
          {inGoogle > 0 && <> {inGoogle === 1 ? "1 Termin liegt" : `${inGoogle} Termine liegen`} im Google-Kalender und {inGoogle === 1 ? "lässt" : "lassen"} sich nur dort löschen.</>}</p>
        <div className="actions"><button type="button" className="btn primary" onClick={reset}>Weiter erfassen</button></div>
      </div>
    );

  if (rows) {
    const set = (key: number, patch: Record<string, unknown>) => setRows(rows.map((r) => (r.key === key ? ({ ...r, ...patch } as Row) : r)));
    const chosen = rows.filter((r) => r.on);
    const hasEvents = rows.some((r) => r.type === "event"), toGoogle = target.startsWith("g:") && chosen.some((r) => r.type === "event");
    const strip = (l: Row[]) => l.map(({ on: _on, key: _key, ...i }) => i);
    // Erst Google, dann der Rest. Was geschrieben ist, verschwindet aus der Liste, damit ein neuer Versuch nichts verdoppelt.
    const save = () => start(async () => {
      setError("");
      let left = chosen, google = inGoogle;
      try {
        if (toGoogle) {
          const g = await applyGoogleCapture(strip(chosen), target);
          if ("error" in g) { setError(g.error); return; }
          const events = chosen.filter((r) => r.type === "event"), written = new Set(events.slice(0, g.added).map((r) => r.key));
          google += g.added;
          setInGoogle(google);
          setRows(rows.filter((r) => !written.has(r.key)));
          if (g.failed) { setError(`${g.added} von ${events.length} Terminen sind in Google. ${g.failed}`); return; }
          left = chosen.filter((r) => r.type !== "event");
        }
        let added = google;
        if (left.length) {
          const r = await applyCapture(kind, strip(left), pupil);
          if ("error" in r) { setError(r.error); return; }
          added += r.added;
        }
        setRows(null); setDone(added);
      } catch {
        setError("Die Verbindung ist abgebrochen. Bitte im Kalender nachsehen, bevor du es noch einmal versuchst.");
      }
    });
    const input = (r: Row, field: string, label: string, type = "text") => (
      <label className="cap-f"><span>{label}</span><input type={type} value={(r as unknown as Record<string, string>)[field]} onChange={(e) => set(r.key, { [field]: e.target.value })} /></label>
    );
    const who = (r: Row & { personId: number }) => (
      <label className="cap-f"><span>Wer</span>
        <select value={r.personId} onChange={(e) => set(r.key, { personId: Number(e.target.value) })}>
          <option value={0}>{r.type === "event" ? "Alle" : "Allgemein"}</option>
          {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
    );
    return (
      <div className="capture">
        <p className="lead">Bitte prüfen. Gespeichert wird nur, was angehakt ist.</p>
        {hasEvents && targets.length > 1 && (
          <Field label="Termine speichern in" hint={target.startsWith("g:") ? "Google-Termine lassen sich nicht über den Verlauf zurücknehmen." : undefined}>
            <select value={target} onChange={(e) => setTarget(e.target.value)}>{targets.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select>
          </Field>
        )}
        {rows.map((r) => (
          <fieldset key={r.key} className={`cap-card${r.on ? "" : " off"}`}>
            <legend>
              <label className="check"><input type="checkbox" checked={r.on} onChange={(e) => set(r.key, { on: e.target.checked })} />
                {r.type === "event" ? "Termin" : r.type === "task" ? "Aufgabe" : r.type === "shopping" ? "Einkauf" : r.type === "lesson" ? "Stunde" : "Rezept"}
              </label>
              {r.dup && <span className="cap-flag">gibt es schon</span>}
              {r.unsure && <span className="cap-flag warn">bitte prüfen</span>}
            </legend>
            {r.type === "event" && <>{input(r, "title", "Titel")}{input(r, "date", "Datum", "date")}{input(r, "startTime", "Von", "time")}{input(r, "endTime", "Bis", "time")}{r.endDate && input(r, "endDate", "Bis Tag", "date")}{input(r, "location", "Ort")}{who(r)}</>}
            {r.type === "task" && <>{input(r, "title", "Aufgabe")}{input(r, "date", "Bis", "date")}{who(r)}</>}
            {r.type === "shopping" && <>{input(r, "name", "Artikel")}{input(r, "amount", "Menge")}</>}
            {r.type === "lesson" && <>{input(r, "subject", "Fach")}
              <label className="cap-f"><span>Tag</span><select value={r.weekday} onChange={(e) => set(r.key, { weekday: Number(e.target.value) })}>{DAYS.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}</select></label>
              {input(r, "startTime", "Von", "time")}{input(r, "endTime", "Bis", "time")}{input(r, "room", "Raum")}</>}
            {r.type === "recipe" && <>{input(r, "title", "Name")}
              <ul className="cap-ing">{r.ingredients.map((i, n) => <li key={n}>{[i.spec, i.name].filter(Boolean).join(" ")}</li>)}</ul></>}
          </fieldset>
        ))}
        <p className="hint">Kosten dieser Auswertung: ca. {(usd * 100).toLocaleString("de-DE", { maximumFractionDigits: 2, minimumFractionDigits: 2 })} US-Cent.</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="actions">
          <button type="button" className="btn" onClick={() => { setRows(null); setError(""); }}>Zurück</button>
          <button type="button" className="btn primary" disabled={busy || !chosen.length} onClick={save}>{busy ? "Einen Moment …" : chosen.length === 1 ? "1 Eintrag übernehmen" : `${chosen.length} Einträge übernehmen`}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="capture">
      <Field label="Was soll erfasst werden?" as="div">
        <div className="chips">
          {(Object.keys(KINDS) as Kind[]).filter((k) => k !== "timetable" || pupils.length > 0).map((k) => (
            <label className="opt" key={k}><input type="radio" name="kind" checked={kind === k} onChange={() => { setKind(k); setError(""); }} />{KINDS[k]}</label>
          ))}
        </div>
      </Field>
      {kind === "timetable" && (
        <Field label="Für wen?">
          <select value={pupil} onChange={(e) => setPupil(Number(e.target.value))}>{pupils.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        </Field>
      )}
      <Field label="Foto oder PDF" as="div">
        <input ref={picker} type="file" accept="image/*,application/pdf" aria-label="Foto oder PDF wählen" onChange={(e) => pick(e.target.files?.[0])} />
      </Field>
      {file?.url && (
        <>
          <div className="cap-crop"
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); from.current = point(e); setBox(null); }}
            onPointerMove={(e) => { if (!from.current) return; const a = from.current, p = point(e); setBox({ x: Math.min(a.x, p.x), y: Math.min(a.y, p.y), w: Math.abs(p.x - a.x), h: Math.abs(p.y - a.y) }); }}
            onPointerUp={() => { from.current = null; setBox((b) => (b && b.w > 0.05 && b.h > 0.05 ? b : null)); }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img ref={img} src={file.url} alt="Gewähltes Foto" draggable={false} />
            {box && <span style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` }} />}
          </div>
          <p className="hint">Zum Zuschneiden einen Rahmen über das Bild ziehen. Gesendet wird nur der Ausschnitt.{box && <> <button type="button" className="link" onClick={() => setBox(null)}>Ganzes Bild</button></>}</p>
        </>
      )}
      {file && !file.url && <p className="hint">{file.name}: Das PDF wird vollständig gesendet.</p>}
      {kind !== "timetable" && (
        <Field label={file ? "Zusätzlicher Hinweis (freiwillig)" : "Oder Text"} hint={file ? undefined : "Ein Satz oder ein ganzer Brief. Diktieren geht über das Mikrofon der Tastatur."}>
          <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder={kind === "recipe" ? "Zutaten einfügen …" : "Freitag 15 Uhr Zahnarzt für Mia"} />
        </Field>
      )}
      <p className="hint">Das geht an <b>{provider}</b>: {file ? "die Datei" : "dein Text"}{file && text ? " und dein Hinweis" : ""}, das heutige Datum{kind === "post" ? " und die Vornamen der Familie" : ""}. Schneide fremde Namen und Adressen vorher ab.</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="actions">
        {(file || text) && <button type="button" className="btn" onClick={reset} disabled={busy}>Verwerfen</button>}
        <button type="button" className="btn primary" disabled={busy || (!file && !text.trim()) || (kind === "timetable" && !file)} onClick={send}>{busy ? "Wird ausgewertet …" : "Auswerten"}</button>
      </div>
    </div>
  );
}
