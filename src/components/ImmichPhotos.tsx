"use client";
import { useEffect, useRef, useState } from "react";
import { ActionButton, ActionForm } from "./ActionForm";
import { immichChoices, previewImmichPhotos, saveImmichPhotos, syncImmichNow, type Choices } from "@/app/immich-actions";
import type { ImmichChoice } from "@/lib/immich";
import { hasSource, LIMIT, PERIODS, type ImmichPick, type Period } from "@/lib/immich-core";

type Preview = { total: number; more: boolean; thumbs: string[] } | { error: string };
const nf = (n: number) => n.toLocaleString("de-DE");
const photos = (n: number) => `${nf(n)} ${n === 1 ? "Foto" : "Fotos"}`;

/** Auswahl der Fotos aus Immich mit Vorschau. Speichern macht Immich zur Quelle des Fotorahmens. */
export function ImmichPhotosForm({ active }: { active: boolean }) {
  const [c, setC] = useState<Choices | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pick, setPick] = useState<ImmichPick | null>(null);
  const [notOpen, setNotOpen] = useState(false);
  const load = () => {
    setError(null);
    immichChoices().then((r) => {
      if ("error" in r) return setError(r.error);
      // Was es in Immich nicht mehr gibt, ist nicht mehr anwählbar und fällt beim Speichern weg
      const a = new Set(r.albums.map((x) => x.id)), p = new Set(r.people.map((x) => x.id));
      setC(r);
      setNotOpen(r.pick.notAlbums.length + r.pick.notPeople.length > 0);
      setPick({ ...r.pick, albums: r.pick.albums.filter((x) => a.has(x)), notAlbums: r.pick.notAlbums.filter((x) => a.has(x)), people: r.pick.people.filter((x) => p.has(x)), notPeople: r.pick.notPeople.filter((x) => p.has(x)) });
    }).catch(() => setError("Heimathafen ist gerade nicht erreichbar."));
  };
  useEffect(load, []);
  if (error) return <><p className="form-error" role="alert">{error}</p><div className="actions"><button type="button" className="btn" onClick={load}>Erneut versuchen</button></div></>;
  if (!c || !pick) return <p className="hint" role="status">Lade Alben und Personen aus Immich …</p>;

  const set = (p: Partial<ImmichPick>) => setPick({ ...pick, ...p });
  const flip = (k: "albums" | "people" | "notAlbums" | "notPeople", id: string) => set({ [k]: pick[k].includes(id) ? pick[k].filter((x) => x !== id) : [...pick[k], id] });
  const nots = pick.notAlbums.length + pick.notPeople.length;
  return (
    <ActionForm action={() => saveImmichPhotos(pick)} submitLabel={active ? "Speichern" : "Speichern und anzeigen"} className="immich"
      extra={active && <ActionButton action={syncImmichNow} className="btn">Jetzt abgleichen</ActionButton>}>
      <p className="lead">Gezeigt wird, was in mindestens einer deiner Auswahlen vorkommt. Tipp: Leg in Immich ein Album „Wanddisplay“ an und füll es am Handy.</p>

      <h3>Alben</h3>
      <Tiles kind="album" items={c.albums.filter((a) => !pick.notAlbums.includes(a.id))} on={pick.albums} flip={(id) => flip("albums", id)} empty="In Immich gibt es noch keine Alben." />

      <h3>Personen</h3>
      <Tiles kind="person" items={c.people.filter((p) => !pick.notPeople.includes(p.id))} on={pick.people} flip={(id) => flip("people", id)} empty="Noch keine Personen mit Namen. Gib den Gesichtern in Immich Namen, dann erscheinen sie hier." />

      <h3>Favoriten</h3>
      <label className="check"><input type="checkbox" checked={pick.favorites} onChange={(e) => set({ favorites: e.target.checked })} /> Alle Favoriten aus Immich zeigen</label>

      <details className="howto" open={notOpen} onToggle={(e) => setNotOpen(e.currentTarget.open)}>
        <summary>Nie zeigen{nots ? ` (${nots})` : ""}</summary>
        <p className="hint">Geht immer vor, auch wenn ein Foto in einem gewählten Album liegt. Bei Personen zählt, wen Immich auf dem Foto erkannt hat.</p>
        <Chips label="Alben" items={c.albums.filter((a) => !pick.albums.includes(a.id))} on={pick.notAlbums} flip={(id) => flip("notAlbums", id)} />
        <Chips label="Personen" items={c.people.filter((p) => !pick.people.includes(p.id))} on={pick.notPeople} flip={(id) => flip("notPeople", id)} />
      </details>

      <div className="row im-row">
        <label className="field"><span className="lbl">Aufgenommen</span>
          <select value={pick.period} onChange={(e) => set({ period: e.target.value as Period })}>{Object.entries(PERIODS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </label>
        <label className="field"><span className="lbl">Fotos pro Tag</span>
          <input type="number" min={LIMIT.min} max={LIMIT.max} required value={pick.limit || ""} onChange={(e) => set({ limit: Number(e.target.value) })} />
        </label>
      </div>
      {pick.period === "custom" && (
        <div className="row im-row">
          <label className="field"><span className="lbl">Von (optional)</span><input type="date" value={pick.from} onChange={(e) => set({ from: e.target.value })} /></label>
          <label className="field"><span className="lbl">Bis (optional)</span><input type="date" value={pick.to} onChange={(e) => set({ to: e.target.value })} /></label>
        </div>
      )}
      <PreviewBox pick={pick} />
    </ActionForm>
  );
}

function Tiles({ kind, items, on, flip, empty }: { kind: "album" | "person"; items: ImmichChoice[]; on: string[]; flip: (id: string) => void; empty: string }) {
  const [q, setQ] = useState("");
  if (!items.length) return <p className="hint">{empty}</p>;
  const ql = q.trim().toLowerCase();
  const shown = items.filter((i) => !ql || on.includes(i.id) || i.name.toLowerCase().includes(ql));
  return (
    <>
      {items.length > 12 && <input type="search" className="im-search" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} placeholder={kind === "album" ? "Album suchen" : "Person suchen"} aria-label={kind === "album" ? "Album suchen" : "Person suchen"} />}
      <div className={`im-tiles ${kind}`}>
        {shown.map((i) => (
          <label key={i.id} className="im-tile">
            <input type="checkbox" checked={on.includes(i.id)} onChange={() => flip(i.id)} />
            <span className="im-pic">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {i.cover && <img src={`/api/immich/${kind}/${i.id}`} alt="" loading="lazy" onError={(e) => { e.currentTarget.hidden = true; }} />}
            </span>
            <b>{i.name}</b>
            {i.count !== undefined && <small>{nf(i.count)}</small>}
          </label>
        ))}
      </div>
    </>
  );
}

function Chips({ label, items, on, flip }: { label: string; items: ImmichChoice[]; on: string[]; flip: (id: string) => void }) {
  if (!items.length) return null;
  return (
    <div className="im-not">
      <span className="lbl">{label}</span>
      <div className="chips">
        {items.map((i) => <label key={i.id} className="opt"><input type="checkbox" checked={on.includes(i.id)} onChange={() => flip(i.id)} />{i.name}</label>)}
      </div>
    </div>
  );
}

function PreviewBox({ pick }: { pick: ImmichPick }) {
  const [r, setR] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const n = useRef(0);
  const { limit: _limit, ...rest } = pick; // die Anzahl ändert nichts daran, was passt
  const key = JSON.stringify(rest), any = hasSource(pick);
  useEffect(() => {
    const me = ++n.current;
    if (!any) { setR(null); setBusy(false); return; }
    setBusy(true);
    const t = setTimeout(() => {
      previewImmichPhotos(JSON.parse(key)).catch(() => ({ error: "Die Vorschau konnte nicht geladen werden." }))
        .then((x) => { if (me === n.current) { setR(x); setBusy(false); } });
    }, 500);
    return () => clearTimeout(t);
  }, [key, any]);
  if (!any) return <p className="hint">Noch nichts ausgewählt. Heimathafen zeigt nie von sich aus die ganze Mediathek.</p>;
  if (!r) return <p className="hint" role="status">Suche passende Fotos …</p>;
  if ("error" in r) return <p className="form-error" role="alert">{r.error}</p>;
  const limit = Math.min(LIMIT.max, Math.max(LIMIT.min, pick.limit || LIMIT.dflt));
  return (
    <div className="im-prev" aria-busy={busy}>
      <p role="status"><b>{r.more ? `Mehr als ${photos(r.total)}` : photos(r.total)} {r.total === 1 ? "passt" : "passen"}.</b>{r.total > limit && ` Jeden Tag werden ${limit} davon neu ausgelost.`}</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {r.thumbs.length > 0 && <div className="im-thumbs">{r.thumbs.map((t, i) => <img key={i} src={t} alt="" />)}</div>}
    </div>
  );
}
