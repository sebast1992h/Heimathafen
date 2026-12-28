"use client";
import { WeatherSource } from "./WeatherSource";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSafeTransition } from "@/lib/use-safe-transition";
import { addTripItem, addWeatherItems, buyTripItem, checkTripItem, declineWeather, deleteBag, moveToBag, removeTripItem, saveBag, toggleTripBag, updateTripItem } from "@/app/trip-actions";
import { ActionButton, ActionForm } from "./ActionForm";
import { Avatar } from "./Avatar";
import { ProgressBar } from "./ExpeditionParts";
import { Field } from "./Forms";
import { ModalShell } from "./Modal";
import { EmojiPicker } from "./Pickers";
import { Chips, TRAVEL_EMOJIS, type Meta } from "./TripGearParts";
import type { BagOpt } from "./TripForm";
import { colorVars } from "@/lib/colors";
import { countItems, percent, PHASES, type Phase } from "@/lib/trip-core";
import type { Person } from "@/lib/types";

export type ItemView = { id: number; name: string; qty: number; phase: Phase; userId: number | null; petId: number | null; categoryId: number | null; bagId: number | null; checked: boolean; byChild: boolean; unused: boolean; shop: null | "open" | "bought" };
/** Spalte: "u3" Person, "p1" Tier, "" für alle */
export type OwnerView = { key: string; p: Person };
type Mode = "who" | "cat" | "bag";
const HIDE = "hh_trip_hide";
const CHK = <svg viewBox="0 0 24 24" strokeWidth="3.2"><path d="m6 12.5 4 4 8-9" /></svg>;

export type TripViewProps = {
  tripId: number; items: ItemView[]; owners: OwnerView[]; everyone: OwnerView[]; cats: Meta[]; bags: BagOpt[];
  canEdit: boolean; readOnly: boolean; kidId: number | null; start: Phase; focus: string; only: string | null;
};

/** Die Packliste. `everyone` enthält auch Personen, die nicht (mehr) mitkommen, nur für die Anzeige. `focus` ist am Handy zuerst sichtbar, `only` der Personenfilter der Kopfzeile. */
export function TripView({ tripId, items: given, owners, everyone, cats, bags, canEdit, readOnly, kidId, start: startPhase, focus, only }: TripViewProps) {
  const [flip, setFlip] = useState<Record<number, boolean>>({}); // sofort sichtbar, bis der Server nachzieht
  const [bagFlip, setBagFlip] = useState<Record<number, number | null>>({});
  const [phase, setPhase] = useState<Phase>(startPhase);
  const [mode, setMode] = useState<Mode>("who");
  const [hide, setHide] = useState(false);
  const [person, setPerson] = useState(focus);
  const [open, setOpen] = useState<number | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [, start] = useSafeTransition();
  const [drag, setDrag] = useState<{ x: number; y: number; label: string } | null>(null);
  const [hot, setHot] = useState<string | null>(null);
  const hotRef = useRef<string | null>(null);
  useEffect(() => { try { setHide(localStorage.getItem(HIDE) === "1"); } catch { /* Speicher gesperrt */ } }, []);
  // Vorgriffe erst fallen lassen, wenn der Server denselben Stand liefert: schnelles Abhaken flackert sonst
  useEffect(() => {
    setFlip((f) => { const n = Object.entries(f).filter(([id, v]) => given.some((i) => i.id === Number(id) && i.checked !== v)); return n.length === Object.keys(f).length ? f : Object.fromEntries(n); });
    setBagFlip((f) => { const n = Object.entries(f).filter(([id, v]) => given.some((i) => i.id === Number(id) && i.bagId !== v)); return n.length === Object.keys(f).length ? f : Object.fromEntries(n); });
  }, [given]);

  const items = useMemo(() => given.map((i) => ({ ...i, checked: flip[i.id] ?? i.checked, bagId: i.id in bagFlip ? bagFlip[i.id] : i.bagId })), [given, flip, bagFlip]);
  const ownerKey = (i: ItemView) => { const k = i.userId ? `u${i.userId}` : i.petId ? `p${i.petId}` : ""; return owners.some((o) => o.key === k) ? k : ""; };
  const ownerOf = (i: ItemView) => everyone.find((o) => o.key === (i.userId ? `u${i.userId}` : i.petId ? `p${i.petId}` : "-"))?.p;
  const check = (i: ItemView) => {
    if (readOnly) return;
    const v = !i.checked;
    setFlip((f) => ({ ...f, [i.id]: v }));
    start(async () => {
      const r = await checkTripItem(i.id, v);
      setErr("error" in r ? r.error : "");
      if ("error" in r) setFlip((f) => { const n = { ...f }; delete n[i.id]; return n; });
    });
  };
  const toggleHide = () => { const v = !hide; setHide(v); try { localStorage.setItem(HIDE, v ? "1" : "0"); } catch { /* ignorieren */ } };

  const startDrag = (e: React.PointerEvent, i: ItemView) => {
    if (e.button > 0) return;
    e.preventDefault();
    const upd = (k: string | null) => { hotRef.current = k; setHot(k); };
    const move = (ev: PointerEvent) => {
      setDrag({ x: ev.clientX, y: ev.clientY, label: i.name });
      upd((document.elementFromPoint(ev.clientX, ev.clientY)?.closest("[data-bag]") as HTMLElement | null)?.dataset.bag ?? null);
    };
    const end = (ok: boolean) => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", cancel);
      const k = hotRef.current;
      upd(null); setDrag(null);
      const bag = k === null ? undefined : Number(k) || null;
      if (!ok || bag === undefined || bag === i.bagId) return;
      setBagFlip((f) => ({ ...f, [i.id]: bag }));
      start(async () => {
        const r = await moveToBag(i.id, bag);
        setErr("error" in r ? r.error : "");
        if ("error" in r) setBagFlip((f) => { const n = { ...f }; delete n[i.id]; return n; });
      });
    };
    const up = () => end(true), cancel = () => end(false);
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", cancel);
  };

  const inPhase = items.filter((i) => i.phase === phase);
  const all = countItems(items);
  const order = (l: ItemView[]) => [...l].sort((a, b) => Number(a.checked) - Number(b.checked) || a.id - b.id);
  const row = (i: ItemView, showOwner: boolean, grip = false) => {
    const o = showOwner || (ownerKey(i) === "" && (i.userId || i.petId)) ? ownerOf(i) : undefined;
    return (
      <div key={i.id} className={`ti${i.checked ? " done" : ""}`} data-item={i.name}>
        {grip && <span className="grip" aria-label={`${i.name} in ein anderes Gepäckstück ziehen`} onPointerDown={(e) => startDrag(e, i)}>⠿</span>}
        <button type="button" className="tck" aria-pressed={i.checked} aria-label={`${i.name} ${i.checked ? "wieder öffnen" : "abhaken"}`} disabled={readOnly} onClick={() => check(i)}>{CHK}</button>
        <button type="button" className="tn" onClick={() => setOpen(i.id)}><span>{i.name}</span>{i.shop && !i.checked && <em className={`tshop${i.shop === "bought" ? " ok" : ""}`} title={i.shop === "bought" ? "Gekauft, noch nicht eingepackt" : "Steht auf der Einkaufsliste"}>🛒{i.shop === "bought" ? " ✓" : ""}</em>}{i.unused && <em className="tunused">nicht gebraucht</em>}{i.qty > 1 && <small>{i.qty}×</small>}</button>
        {o && <Avatar p={o} size="sm" />}
      </div>
    );
  };
  const byCat = (l: ItemView[], showOwner = false) => {
    const known = (i: ItemView) => cats.some((c) => c.id === i.categoryId);
    return [...cats.map((c) => ({ key: c.id, label: `${c.emoji ?? ""} ${c.name}`, rows: l.filter((i) => i.categoryId === c.id) })), { key: 0, label: "📦 Sonstiges", rows: l.filter((i) => !known(i)) }]
      .filter((s) => s.rows.some((i) => !hide || !i.checked))
      .map((s) => <div className="tsec" key={s.key}><div className="tcat">{s.label}</div>{order(s.rows).filter((i) => !hide || !i.checked).map((i) => row(i, showOwner))}</div>);
  };
  const colHead = (title: React.ReactNode, l: ItemView[], avatar?: Person) => {
    const c = countItems(l);
    return (
      <>
        <div className="colhead">{avatar && <Avatar p={avatar} size="sm" />}<span className="tname">{title}</span><small>{c.done}/{c.total}</small></div>
        <div className="tbar"><i style={{ width: `${percent(c)}%` }} /></div>
      </>
    );
  };
  const mayAdd = (key: string) => !readOnly && (kidId === null || key === `u${kidId}`);
  const shown = owners.filter((o) => !only || o.key === only || o.key === "");
  const current = open === null ? null : items.find((i) => i.id === open) ?? null;
  const hidden = hide ? inPhase.filter((i) => i.checked).length : 0;

  return (
    <>
      <div className="tline"><ProgressBar percent={percent(all)} label={`${all.done} von ${all.total} erledigt`} /><b>{all.total > 0 && all.done === all.total ? "Alles erledigt 🎉" : `${all.done} von ${all.total} erledigt`}</b></div>
      <div className="ttools">
        <div className="viewswitch tphase" role="tablist" aria-label="Zeitpunkt">
          {PHASES.map((p) => {
            const c = countItems(items, p.key), left = c.total - c.done;
            return <button type="button" key={p.key} role="tab" aria-selected={phase === p.key} className={`pill${phase === p.key ? " on" : ""}`} onClick={() => setPhase(p.key)}><span className="lg">{p.label}</span><span className="sm">{p.short}</span>{left > 0 ? <span className="cnt">{left}</span> : c.total > 0 ? " ✓" : ""}</button>;
          })}
        </div>
        <div className="grow" />
        <div className="viewswitch tmode" role="tablist" aria-label="Ansicht">
          {([["who", "Personen"], ["cat", "Kategorien"], ["bag", "Gepäck"]] as const).map(([k, l]) => <button type="button" key={k} role="tab" aria-selected={mode === k} className={`pill${mode === k ? " on" : ""}`} onClick={() => setMode(k)}>{l}</button>)}
        </div>
        <select className="viewselect tmodesel" aria-label="Ansicht" value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
          <option value="who">Personen</option><option value="cat">Kategorien</option><option value="bag">Gepäck</option>
        </select>
        <button type="button" className={`iconbtn teye${hide ? " off" : ""}`} aria-pressed={hide} title={hide ? "Erledigtes einblenden" : "Erledigtes ausblenden"} aria-label={hide ? "Erledigtes einblenden" : "Erledigtes ausblenden"} onClick={toggleHide}>{hide ? "🙈" : "👁️"}</button>
      </div>
      {err && <p className="form-error" role="alert" style={{ padding: "0 1.5rem" }}>{err}</p>}
      {hidden > 0 && <p className="hint thidden">{hidden === 1 ? "1 erledigter Eintrag ausgeblendet" : `${hidden} erledigte Einträge ausgeblendet`}</p>}
      {mode === "who" && (
        <div className="twho" role="tablist" aria-label="Person">
          {shown.map((o) => <button type="button" key={o.key} role="tab" aria-selected={person === o.key} className={person === o.key ? "on" : ""} style={colorVars(o.p.colorKey)} onClick={() => setPerson(o.key)}><Avatar p={o.p} size="sm" />{o.p.name}</button>)}
        </div>
      )}
      <div className={`cols trip ${mode}`}>
        {mode === "who" && shown.map((o) => {
          const l = inPhase.filter((i) => ownerKey(i) === o.key);
          return (
            <section key={o.key} className={`col${person === o.key ? " cur" : ""}`} style={colorVars(o.p.colorKey)} data-owner={o.p.name} aria-label={o.p.name}>
              {colHead(o.p.name, l, o.p)}
              {mayAdd(o.key) && <button type="button" className="tadd" onClick={() => setAdding(o.key)}>+ Ergänzen</button>}
              {l.length === 0 && <p className="hint">Hier ist nichts zu tun.</p>}
              {byCat(l)}
            </section>
          );
        })}
        {mode === "cat" && [...cats, { id: 0, name: "Sonstiges", emoji: "📦" }].map((c) => {
          const l = inPhase.filter((i) => (cats.some((x) => x.id === i.categoryId) ? i.categoryId : 0) === c.id && (!only || ownerKey(i) === only || ownerKey(i) === ""));
          return l.length > 0 && <section key={c.id} className="col" style={colorVars("grey")} aria-label={c.name}>{colHead(`${c.emoji ?? ""} ${c.name}`, l)}{order(l).filter((i) => !hide || !i.checked).map((i) => row(i, true))}</section>;
        })}
        {mode === "bag" && [...bags, { id: 0, name: "Ohne Gepäckstück", emoji: "📦", userId: null }].map((b) => {
          const l = inPhase.filter((i) => (i.bagId ?? 0) === b.id);
          const c = everyone.find((o) => b.userId && o.key === `u${b.userId}`)?.p.colorKey ?? (b.id ? "mint" : "grey");
          return (
            <section key={b.id} className={`col${hot === String(b.id) ? " hot" : ""}`} data-bag={b.id} style={colorVars(c)} aria-label={b.name}>
              {colHead(`${b.emoji ?? "🧳"} ${b.name}`, l)}
              {order(l).filter((i) => !hide || !i.checked).map((i) => row(i, true, canEdit && !readOnly))}
            </section>
          );
        })}
      </div>
      {drag && <div className="bl-ghost" style={{ left: drag.x + 12, top: drag.y + 12 }}>{drag.label}</div>}
      {adding !== null && (
        <ModalShell title={adding ? `Für ${owners.find((o) => o.key === adding)?.p.name} ergänzen` : "Für alle ergänzen"} onClose={() => setAdding(null)}>
          <AddItems tripId={tripId} owner={adding} phase={phase} cats={cats} />
        </ModalShell>
      )}
      {current && (
        <ModalShell title={current.name} onClose={() => setOpen(null)}>
          <ItemDialog item={current} owners={owners} owner={ownerOf(current)} cats={cats} bags={bags} canEdit={canEdit && !readOnly} mayBuy={!readOnly} mayRemove={!readOnly && (canEdit || (current.byChild && (kidId === null || current.userId === kidId)))} />
        </ModalShell>
      )}
    </>
  );
}

/** Mehrere Dinge hintereinander ergänzen: Enter legt an, das Feld bleibt bereit. */
function AddItems({ tripId, owner, phase, cats }: { tripId: number; owner: string; phase: Phase; cats: Meta[] }) {
  const [err, setErr] = useState("");
  const [added, setAdded] = useState<string[]>([]);
  const [busy, start] = useSafeTransition();
  const ref = useRef<HTMLInputElement>(null);
  return (
    <form onSubmit={(e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget), name = String(fd.get("name") ?? "").trim();
      start(async () => {
        const r = await addTripItem(tripId, fd);
        if ("error" in r) { setErr(r.error); return; }
        setErr(""); setAdded((a) => [...a, name]);
        if (ref.current) { ref.current.value = ""; ref.current.focus(); }
      });
    }}>
      <input type="hidden" name="owner" value={owner} />
      <Field label="Was?"><input ref={ref} name="name" required maxLength={80} autoComplete="off" autoFocus placeholder="z. B. Teddy" /></Field>
      <div className="row">
        <Field label="Menge"><input name="qty" type="number" min={1} max={999} defaultValue={1} /></Field>
        <Field label="Kategorie"><select name="categoryId" defaultValue=""><option value="">Sonstiges</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>)}</select></Field>
      </div>
      <Field label="Wann?" as="div"><Chips name="phase" options={PHASES.map((p) => ({ value: p.key, label: p.label }))} value={[phase]} /></Field>
      {added.length > 0 && <p className="flash" role="status">Ergänzt: {added.join(", ")}</p>}
      {err && <p className="form-error" role="alert">{err}</p>}
      <div className="actions"><button className="btn primary" disabled={busy}>Hinzufügen</button></div>
    </form>
  );
}

function ItemDialog({ item, owners, owner, cats, bags, canEdit, mayRemove, mayBuy }: { item: ItemView; owners: OwnerView[]; owner?: Person; cats: Meta[]; bags: BagOpt[]; canEdit: boolean; mayRemove: boolean; mayBuy: boolean }) {
  const key = item.userId ? `u${item.userId}` : item.petId ? `p${item.petId}` : "";
  const buy = item.shop === "open" ? <p className="tshopline">🛒 Steht auf der Einkaufsliste</p>
    : mayBuy && !item.checked && (
      <div className="tshopline">
        {item.shop === "bought" && <span>🛒 Gekauft, noch nicht eingepackt</span>}
        <ActionButton action={() => buyTripItem(item.id)} className="btn buy">🛒 {item.shop === "bought" ? "Fehlt noch einmal" : "Fehlt"}: auf die Einkaufsliste</ActionButton>
      </div>
    );
  const remove = mayRemove && <ActionButton action={() => removeTripItem(item.id)} className="btn danger">Entfernen</ActionButton>;
  if (!canEdit) {
    const bag = bags.find((b) => b.id === item.bagId);
    return (
      <div className="details">
        <p>{item.qty}× · {owner?.name ?? "Für alle"}{bag ? ` · ${bag.emoji ?? "🧳"} ${bag.name}` : ""}</p>
        {buy}
        {remove && <div className="actions">{remove}</div>}
      </div>
    );
  }
  return (
    <ActionForm action={(fd) => updateTripItem(item.id, fd)} submitLabel="Speichern" extra={remove}>
      {buy}
      <Field label="Name"><input name="name" required maxLength={80} defaultValue={item.name} autoComplete="off" /></Field>
      <div className="row">
        <Field label="Menge"><input name="qty" type="number" min={1} max={999} required defaultValue={item.qty} /></Field>
        <Field label="Für"><select name="owner" defaultValue={key}>
          {owners.map((o) => <option key={o.key} value={o.key}>{o.p.name}</option>)}
          {!owners.some((o) => o.key === key) && <option value={key}>{owner?.name ?? "Unbekannt"} (kommt nicht mit)</option>}
        </select></Field>
      </div>
      <Field label="Wann?" as="div"><Chips name="phase" options={PHASES.map((p) => ({ value: p.key, label: p.label }))} value={[item.phase]} /></Field>
      <Field label="Kategorie"><select name="categoryId" defaultValue={item.categoryId ?? ""}><option value="">Sonstiges</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>)}</select></Field>
      {bags.length > 0 && <Field label="Wohin?" as="div"><Chips name="bagId" options={[...bags.map((b) => ({ value: b.id, label: `${b.emoji ?? "🧳"} ${b.name}` })), { value: 0, label: "Ohne" }]} value={[item.bagId ?? 0]} /></Field>}
    </ActionForm>
  );
}

/** Gepäckstücke der Familie: was kommt auf diese Reise mit? */
export function BagManager({ tripId, bags, bagIds, people }: { tripId: number; bags: BagOpt[]; bagIds: number[]; people: { id: number; name: string }[] }) {
  const [edit, setEdit] = useState<BagOpt | "new" | null>(null);
  const cur = edit === "new" ? undefined : edit ?? undefined;
  return (
    <>
      <p className="lead">Gepäckstücke gehören der Familie und stehen bei jeder Reise bereit. Hat eines einen Besitzer, landen dessen Sachen zuerst darin.</p>
      <div className="list" style={{ padding: 0 }}>
        {bags.map((b) => (
          <div className="row-item" key={b.id} data-bagrow={b.name}>
            <span>{b.emoji ?? "🧳"} {b.name}</span>{b.userId && <small className="hint">{people.find((p) => p.id === b.userId)?.name}</small>}
            <span className="rowbtns">
              <ActionButton action={() => toggleTripBag(tripId, b.id)} className={`btn small${bagIds.includes(b.id) ? " primary" : ""}`} keepOpen>{bagIds.includes(b.id) ? "✓ kommt mit" : "bleibt hier"}</ActionButton>
              <button type="button" className="btn small" aria-label={`${b.name} bearbeiten`} onClick={() => setEdit(b)}>✎</button>
            </span>
          </div>
        ))}
        <div><button type="button" className="btn primary small" onClick={() => setEdit("new")}>+ Gepäckstück</button></div>
      </div>
      {edit && (
        <ModalShell title={cur ? cur.name : "Neues Gepäckstück"} onClose={() => setEdit(null)}>
          <ActionForm action={saveBag} submitLabel="Speichern" extra={cur && <ActionButton action={() => deleteBag(cur.id)} className="btn danger" confirm={`„${cur.name}“ löschen? Die Einträge bleiben, stehen aber in keinem Gepäckstück mehr.`}>Löschen</ActionButton>}>
            {cur ? <input type="hidden" name="id" value={cur.id} /> : <input type="hidden" name="tripId" value={tripId} />}
            <Field label="Name"><input name="name" required maxLength={40} defaultValue={cur?.name} placeholder="z. B. Großer Koffer" autoComplete="off" /></Field>
            <Field label="Gehört"><select name="userId" defaultValue={cur?.userId ?? ""}><option value="">allen</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
            <Field label="Symbol" as="div"><EmojiPicker name="emoji" defaultValue={cur?.emoji ?? "🧳"} first={["🧳", "🎒", "👜", "🧊", "🛍️", "📦", "🚗", ...TRAVEL_EMOJIS]} /></Field>
          </ActionForm>
        </ModalShell>
      )}
    </>
  );
}

/** Vorschlag zum Wetter am Reiseziel: hinzufügen oder ablehnen, nie von allein. */
export function WeatherHint({ tripId, wkey, emoji, text, names, count, until, link }: { tripId: number; wkey: string; emoji: string; text: string; names: string; count: number; until?: string; link: boolean }) {
  return (
    <div className="tbanner" data-weather={wkey}>
      <span>{emoji} {text}. {names} mitnehmen?{until && <small> Vorhersage reicht erst bis {until}</small>} <small className="wsource"><WeatherSource link={link} /></small></span>
      <ActionButton action={() => addWeatherItems(tripId, wkey)} className="btn primary small" keepOpen>{count} hinzufügen</ActionButton>
      <ActionButton action={() => declineWeather(tripId, wkey)} className="btn small" keepOpen>Nicht nötig</ActionButton>
    </div>
  );
}
