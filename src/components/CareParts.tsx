"use client";
import { useEffect, useRef, useState } from "react";
import { addCareMoment, saveCareReview, thankCare, deleteCareArea, finishCareView, saveCareArea, saveCareView, saveCareWork, startCareRound } from "@/app/care-actions";
import { allWho, ANSWER_MAX, complete, MOMENT_IDEAS, MOMENT_MAX, EMPTY, halfText, hintsFor, hoursField, LEVELS, OTHER, parseHours, think, doing, type Half, type Template, type Values } from "@/lib/care-core";
import { useSafeTransition } from "@/lib/use-safe-transition";
import { ActionButton, ActionForm } from "./ActionForm";
import { Avatar } from "./Avatar";
import { EmojiPicker } from "./Pickers";
import { colorVars } from "@/lib/colors";

export type CareFace = { id: number; name: string; colorKey: string; emoji: string | null; photoName: string | null };
type Area = { id: number; key: string | null; title: string; emoji: string | null };

/** Wer und wie viel für eine Hälfte. `meId` nennt die eigene Person „Ich“. */
function HalfPicker({ kind, hint, value, people, meId, onChange }: { kind: "think" | "do"; hint: string; value: Half; people: CareFace[]; meId?: number; onChange: (h: Half) => void }) {
  const level = LEVELS.some(([m]) => m === value.min);
  const [own, setOwn] = useState(value.min > 0 && !level), [text, setText] = useState(value.min > 0 && !level ? hoursField(value.min) : "");
  const all = allWho(people.map((p) => p.id)), label = kind === "think" ? "Denken" : "Machen";
  const bad = own && text.trim() !== "" && !parseHours(text);
  return (
    <fieldset className="carehalf">
      <legend>{kind === "think" ? "💭" : "✋"} {label} <small>{hint}</small></legend>
      <div className="chips" role="group" aria-label={`${label}: Wer?`}>
        {people.map((p) => (
          <button type="button" key={p.id} className="carechip" style={colorVars(p.colorKey)} aria-pressed={value.who === String(p.id)} onClick={() => onChange({ ...value, who: String(p.id) })}>
            <Avatar p={p} size="sm" />{p.id === meId ? "Ich" : p.name}
          </button>
        ))}
        {people.length > 1 && <button type="button" className="carechip" aria-pressed={value.who === all} onClick={() => onChange({ ...value, who: all })}>{people.length === 2 ? "Beide" : "Alle gemeinsam"}</button>}
        <button type="button" className="carechip" aria-pressed={value.who === OTHER} onClick={() => onChange({ ...value, who: OTHER })}>Jemand anderes</button>
      </div>
      {value.who !== "" && value.who !== OTHER && (
        <div className="chips" role="group" aria-label={`${label}: Wie viel pro Woche?`}>
          {LEVELS.map(([m, l]) => (
            <button type="button" key={m} className="carechip" aria-pressed={!own && value.min === m} onClick={() => { setOwn(false); onChange({ ...value, min: m }); }}>{l} <small>{m < 60 ? `${m} Min` : `${m / 60} Std`}</small></button>
          ))}
          <button type="button" className="carechip" aria-pressed={own} onClick={() => { setOwn(true); setText(hoursField(value.min || null)); }}>Eigener Wert</button>
          {own && (
            <label className="carehours"><input inputMode="decimal" value={text} aria-invalid={bad} aria-label={`${label}: Stunden pro Woche`} onChange={(e) => { setText(e.target.value); onChange({ ...value, min: parseHours(e.target.value) ?? 0 }); }} /> Std pro Woche</label>
          )}
        </div>
      )}
      {bad && <p className="form-error" role="alert">Bitte Stunden eintragen, zum Beispiel 1,5.</p>}
    </fieldset>
  );
}

function BothHalves({ area, value, people, meId, onChange }: { area: { key: string | null }; value: Values; people: CareFace[]; meId?: number; onChange: (v: Values) => void }) {
  const h = hintsFor(area.key);
  return (
    <>
      <HalfPicker kind="think" hint={h.think} value={think(value)} people={people} meId={meId} onChange={(x) => onChange({ ...value, thinkWho: x.who, thinkMin: x.min })} />
      <HalfPicker kind="do" hint={h.do} value={doing(value)} people={people} meId={meId} onChange={(x) => onChange({ ...value, doWho: x.who, doMin: x.min })} />
    </>
  );
}

/** Bereiche und Beteiligte wählen: beim ersten Mal und für jede neue Runde. */
export function CareRoundForm({ templates, areas, adults, meId, again }: { templates: Template[]; areas: Area[]; adults: CareFace[]; meId: number; again?: boolean }) {
  return (
    <ActionForm action={startCareRound} submitLabel={again ? "Neue Runde starten" : "Los geht’s"}>
      {again && <p className="lead">Alle schätzen noch einmal verdeckt. Die bisherigen Einschätzungen entfallen. Euer Wochenbild ist wieder zu sehen, sobald aufgedeckt ist und ihr euch geeinigt habt.</p>}
      <div className="field"><span className="lbl">Welche Bereiche gibt es bei euch?</span>
        <div className="chips">
          {areas.map((a) => <label className="opt" key={a.id}><input type="checkbox" name="areaId" value={a.id} defaultChecked />{a.emoji} {a.title}</label>)}
          {templates.map((t) => <label className="opt" key={t.key}><input type="checkbox" name="key" value={t.key} defaultChecked={!again} />{t.emoji} {t.title}</label>)}
        </div>
      </div>
      <label className="field"><span className="lbl">Eigene Bereiche</span><input name="own" maxLength={400} placeholder="z. B. Garten, Ehrenamt" /><span className="hint">Mehrere mit Komma trennen.</span></label>
      {adults.length > 2 && (
        <div className="field"><span className="lbl">Wer macht mit?</span>
          <div className="chips">{adults.map((p) => <label className="opt" key={p.id} style={colorVars(p.colorKey)}><input type="checkbox" name="personId" value={p.id} defaultChecked={p.id === meId} /><Avatar p={p} size="sm" />{p.name}</label>)}</div>
        </div>
      )}
    </ActionForm>
  );
}

/** Die eigene, verdeckte Einschätzung: ein Bereich nach dem anderen. Jeder Schritt wird gespeichert. */
export function CareEstimate({ areas, mine, people, meId, workMin }: { areas: Area[]; mine: ({ areaId: number } & Values)[]; people: CareFace[]; meId: number; workMin: number | null }) {
  const [values, setValues] = useState<Record<number, Values>>(() => Object.fromEntries(mine.map((v) => [v.areaId, { thinkWho: v.thinkWho, thinkMin: v.thinkMin, doWho: v.doWho, doMin: v.doMin }])));
  const [at, setAt] = useState(() => { const i = areas.findIndex((a) => !complete(mine.find((v) => v.areaId === a.id))); return i < 0 ? areas.length : i; });
  const [hours, setHours] = useState(hoursField(workMin));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useSafeTransition();
  // Beim Weiterblättern oben anfangen, nicht dort, wo man beim letzten Bereich war
  const top = useRef<HTMLElement>(null), seen = useRef(at);
  useEffect(() => { if (seen.current !== at) { seen.current = at; top.current?.closest(".pscroll")?.scrollTo(0, 0); } }, [at]);
  const area = areas[at] as Area | undefined, value = (area && values[area.id]) ?? EMPTY;
  const go = (to: number) => {
    setError(null);
    if (!area || !values[area.id]) return setAt(to);
    start(async () => { const r = await saveCareView(area.id, value); if ("error" in r) setError(r.error); else setAt(to); });
  };
  return (
    <section className="carestep" ref={top}>
      <div className="carebar" role="progressbar" aria-valuemin={0} aria-valuemax={areas.length} aria-valuenow={at} aria-label="Fortschritt"><i style={{ width: `${(at / areas.length) * 100}%` }} /></div>
      {area ? (
        <>
          <p className="hint">Bereich {at + 1} von {areas.length} · nur du siehst deine Antworten</p>
          <h2>{area.emoji ?? "🏠"} {area.title}</h2>
          <BothHalves key={area.id} area={area} value={value} people={people} meId={meId} onChange={(v) => { setError(null); setValues({ ...values, [area.id]: v }); }} />
        </>
      ) : (
        <>
          <p className="hint">Letzter Schritt</p>
          <h2>💼 Deine Erwerbsarbeit</h2>
          <label className="field"><span className="lbl">Stunden pro Woche, mit Arbeitsweg</span>
            <input inputMode="decimal" value={hours} onChange={(e) => setHours(e.target.value)} placeholder="z. B. 38,5" />
            <span className="hint">Ohne Erwerbsarbeit eine 0. Leer lassen heißt: keine Angabe.</span>
          </label>
          <p className="lead">Nach „Fertig“ wartet deine Einschätzung verdeckt, bis alle so weit sind.</p>
        </>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="actions">
        {at > 0 && <button type="button" className="btn" disabled={pending} onClick={() => go(at - 1)}>Zurück</button>}
        {area
          ? <button type="button" className="btn primary" disabled={pending || !complete(value)} onClick={() => go(at + 1)}>Weiter</button>
          : <button type="button" className="btn primary" disabled={pending} onClick={() => { setError(null); start(async () => { const r = await finishCareView(hours); if ("error" in r) setError(r.error); }); }}>Fertig</button>}
      </div>
    </section>
  );
}

/** Gemeinsamer Stand eines Bereichs, mit den Einschätzungen aller zum Vergleich. */
export function CareAreaForm({ area, start = EMPTY, views = [], people }: { area?: Area; start?: Values; views?: ({ userId: number } & Values)[]; people: CareFace[] }) {
  const [v, setV] = useState<Values>(start);
  return (
    <ActionForm action={saveCareArea} submitLabel="Gemeinsam festhalten" extra={area && <ActionButton action={() => deleteCareArea(area.id)} className="btn danger" confirm={`„${area.title}“ endgültig löschen? Das lässt sich nicht zurücknehmen.`}>Löschen</ActionButton>}>
      {area && <input type="hidden" name="id" value={area.id} />}
      {(Object.keys(EMPTY) as (keyof Values)[]).map((k) => <input key={k} type="hidden" name={k} value={v[k]} />)}
      {start !== EMPTY && people.length > 1 && (
        <div className="field"><span className="lbl">Bereich ganz übergeben</span>
          <div className="chips">{people.map((p) => <button type="button" key={p.id} className="carechip" style={colorVars(p.colorKey)} aria-pressed={v.thinkWho === String(p.id) && v.doWho === String(p.id)} onClick={() => setV({ ...v, thinkWho: String(p.id), doWho: String(p.id) })}><Avatar p={p} size="sm" />An {p.name}</button>)}</div>
          <span className="hint">Wandert nur das Machen, bleibt das Erinnern oft bei derselben Person.</span>
        </div>
      )}
      {views.length > 1 && <CareCompare views={views} people={people} />}
      <BothHalves area={{ key: area?.key ?? null }} value={v} people={people} onChange={setV} />
      <details className="caremore" open={!area}>
        <summary>Name und Symbol</summary>
        <label className="field"><span className="lbl">Name</span><input name="title" defaultValue={area?.title} maxLength={60} required /></label>
        <EmojiPicker name="emoji" defaultValue={area?.emoji ?? "🏠"} />
      </details>
    </ActionForm>
  );
}

export function CareCompare({ views, people }: { views: ({ userId: number } & Values)[]; people: CareFace[] }) {
  return (
    <ul className="carecompare">
      {people.map((p) => {
        const v = views.find((x) => x.userId === p.id);
        return v && (
          <li key={p.id} style={colorVars(p.colorKey)}>
            <b><Avatar p={p} size="sm" />{p.name} sieht es so</b>
            <span>💭 Denken: {halfText(think(v), people)}</span>
            <span>✋ Machen: {halfText(doing(v), people)}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function CareWorkForm({ person, workMin }: { person: CareFace; workMin: number | null }) {
  return (
    <ActionForm action={saveCareWork} submitLabel="Speichern">
      <input type="hidden" name="userId" value={person.id} />
      <label className="field"><span className="lbl">Stunden pro Woche, mit Arbeitsweg</span><input name="hours" inputMode="decimal" defaultValue={hoursField(workMin)} placeholder="z. B. 38,5" />
        <span className="hint">Gerade Urlaub oder Elternzeit? Dann trag ein, was im Moment gilt. Leer heißt: keine Angabe.</span></label>
    </ActionForm>
  );
}

/** Einen Moment festhalten: ein Vorschlag, ein Tipp, fertig. */
export function CareMomentForm({ people, meId }: { people: CareFace[]; meId: number }) {
  const [text, setText] = useState(""), [who, setWho] = useState(meId);
  return (
    <ActionForm action={addCareMoment} submitLabel="Festhalten">
      <input type="hidden" name="forId" value={who} />
      <div className="field"><span className="lbl">Wer hat es getan?</span>
        <div className="chips">{people.map((p) => <button type="button" key={p.id} className="carechip" style={colorVars(p.colorKey)} aria-pressed={who === p.id} onClick={() => setWho(p.id)}><Avatar p={p} size="sm" />{p.id === meId ? "Ich" : p.name}</button>)}</div>
      </div>
      <label className="field"><span className="lbl">Was war es?</span><input name="text" value={text} maxLength={MOMENT_MAX} required onChange={(e) => setText(e.target.value)} placeholder="z. B. dreimal nachts aufgestanden" /></label>
      <div className="chips">{MOMENT_IDEAS.map((t) => <button type="button" key={t} className="carechip" aria-pressed={text === t} onClick={() => setText(t)}>{t}</button>)}</div>
    </ActionForm>
  );
}

export function CareThankForm({ to, ideas, momentId }: { to: CareFace[]; ideas: string[]; momentId?: number }) {
  const [text, setText] = useState(ideas[0] ?? ""), [toId, setTo] = useState(to[0].id);
  return (
    <ActionForm action={thankCare} submitLabel="Zettel senden" className="noteform">
      <input type="hidden" name="toId" value={toId} />
      {momentId && <input type="hidden" name="momentId" value={momentId} />}
      {to.length > 1 && <div className="chips">{to.map((p) => <button type="button" key={p.id} className="carechip" aria-pressed={toId === p.id} onClick={() => setTo(p.id)}><Avatar p={p} size="sm" />{p.name}</button>)}</div>}
      <label className="field"><span className="lbl">Dein Zettel{to.length === 1 ? ` an ${to[0].name}` : ""}</span><textarea name="text" rows={3} maxLength={140} value={text} onChange={(e) => setText(e.target.value)} required /></label>
      {ideas.length > 1 && <div className="chips careideas">{ideas.map((t) => <button type="button" key={t} className="carechip" aria-pressed={text === t} onClick={() => setText(t)}>{t}</button>)}</div>}
      <p className="hint">Kommt als Familienpost aufs Handy, nicht ans Wanddisplay.</p>
    </ActionForm>
  );
}

export function CareReviewForm({ areas, others, mine }: { areas: Area[]; others: string; mine: { seen: string; much: string; areaIds: string } | null }) {
  const picked = (mine?.areaIds ?? "").split(",").map(Number);
  return (
    <ActionForm action={saveCareReview} submitLabel="Fertig" className="noteform">
      <p className="lead">{others ? "Deine Antworten bleiben verdeckt, bis alle fertig sind. Du darfst auch etwas leer lassen." : "Nimm dir kurz Zeit. Du darfst auch etwas leer lassen."}</p>
      <label className="field"><span className="lbl">{others ? `Was hat ${others} getan, das ich fast übersehen hätte?` : "Was habe ich getan, das niemand gesehen hat?"}</span><textarea name="seen" rows={3} maxLength={ANSWER_MAX} defaultValue={mine?.seen} /></label>
      <label className="field"><span className="lbl">Was war mir zu viel?</span><textarea name="much" rows={3} maxLength={ANSWER_MAX} defaultValue={mine?.much} /></label>
      <div className="field"><span className="lbl">Stimmt unser Bild noch, oder sollte ein Bereich wandern?</span>
        <div className="chips">{areas.map((a) => <label className="opt" key={a.id}><input type="checkbox" name="areaId" value={a.id} defaultChecked={picked.includes(a.id)} />{a.emoji} {a.title}</label>)}</div>
        <span className="hint">Nichts antippen heißt: passt so.</span>
      </div>
    </ActionForm>
  );
}
