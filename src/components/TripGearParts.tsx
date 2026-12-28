"use client";
import { useMemo, useState } from "react";
import { useSafeTransition } from "@/lib/use-safe-transition";
import { bulkGear, deleteGear, deleteTripMeta, moveTripMeta, saveGear, saveTripMeta, startTemplates } from "@/app/trip-gear-actions";
import { ActionButton, ActionForm } from "./ActionForm";
import { Field } from "./Forms";
import { ModalButton, ModalShell } from "./Modal";
import { EmojiPicker } from "./Pickers";
import { TripImport } from "./TripImport";
import { SPECIES } from "@/lib/pet-core";
import { amountText, audienceText, GROUPS, PHASES, WEATHERS, type GearRule, type Scope } from "@/lib/trip-core";
import type { Result } from "@/lib/types";

export type Meta = { id: number; name: string; emoji: string | null };
export type GearOpts = { types: Meta[]; cats: Meta[]; people: { id: number; name: string }[]; pets: { id: number; name: string; species: string }[]; trips: string[] };

export const TRAVEL_EMOJIS = ["🏖️", "🏕️", "🥾", "⛷️", "🏙️", "🏡", "🚗", "✈️", "🚆", "⛵", "🧺", "🏊", "🎡", "🧳", "👕", "🪥", "💊", "🪪", "🔌", "🧸", "🍼", "🥪", "🎒", "🐾", "🏠", "📦"];
const speciesLabel = (k: string) => SPECIES[k]?.label ?? k;

/** Erster Besuch: womit soll es losgehen? */
export function GearStart({ opts }: { opts: GearOpts }) {
  return (
    <div className="pscroll">
      <div className="gearstart">
        <h2>Vorlagen für eure Packlisten</h2>
        <p className="lead">Aus den Vorlagen entsteht später mit wenigen Klicks eine Packliste, passend zu Reiseart, Dauer und Mitreisenden.</p>
        <div className="row-item"><span>🎒 Startvorlage für Familien<br /><small className="hint">10 Reisearten und 128 Einträge, vom Schwimmbad bis zum Skiurlaub. Alles lässt sich ändern.</small></span>
          <span className="rowbtns"><ActionButton action={() => startTemplates(true)} className="btn primary small" keepOpen>Startvorlage übernehmen</ActionButton></span></div>
        <div className="row-item"><span>📥 Aus SmartFamilyChecklist importieren<br /><small className="hint">Übernimmt eure Einträge, Kategorien und Urlaubsarten aus dem alten Tool. Mit der Startvorlage kombinierbar.</small></span>
          <span className="rowbtns"><ModalButton label="Importieren" title="Import aus SmartFamilyChecklist" className="btn small"><TripImport opts={opts} /></ModalButton></span></div>
        <div className="row-item"><span>📄 Leer beginnen<br /><small className="hint">Nur Reisearten und Kategorien, die Einträge legst du selbst an.</small></span>
          <span className="rowbtns"><ActionButton action={() => startTemplates(false)} className="btn small" keepOpen>Leer beginnen</ActionButton></span></div>
      </div>
    </div>
  );
}

/** Auswahl als Knöpfe (Radio oder Mehrfachauswahl) im Stil der übrigen Formulare. */
export function Chips<T extends string | number>({ name, options, value, onChange, multi = false }: {
  name: string; options: { value: T; label: string }[]; value: T[]; onChange?: (v: T[]) => void; multi?: boolean;
}) {
  const [own, setOwn] = useState(value);
  const cur = onChange ? value : own;
  const set = onChange ?? setOwn;
  return (
    <div className="chips">
      {options.map((o) => (
        <label className="opt" key={o.value}>
          <input type={multi ? "checkbox" : "radio"} name={name} value={o.value} checked={cur.includes(o.value)}
            onChange={() => set(multi ? (cur.includes(o.value) ? cur.filter((x) => x !== o.value) : [...cur, o.value]) : [o.value])} />
          {o.label}
        </label>
      ))}
    </div>
  );
}

const SCOPES: { value: Scope; label: string }[] = [
  { value: "each", label: "Jede Person" }, { value: "once", label: "Einmal für alle" }, { value: "pet", label: "Haustiere" }, { value: "pet_home", label: "Haustier bleibt zu Hause" },
];

export function GearForm({ gear, opts }: { gear?: GearRule; opts: GearOpts }) {
  const [scope, setScope] = useState<Scope>(gear?.scope ?? "each");
  const [mode, setMode] = useState<"fix" | "day">(gear?.perDay ? "day" : "fix");
  const [always, setAlways] = useState(gear?.always ?? false);
  const persons = scope === "each" || scope === "once";
  return (
    <ActionForm action={saveGear} submitLabel={gear ? "Speichern" : "Eintrag anlegen"}
      extra={gear && <ActionButton action={() => deleteGear([gear.id])} className="btn danger" confirm={`„${gear.name}“ aus den Vorlagen löschen? Bestehende Packlisten ändern sich nicht.`}>Löschen</ActionButton>}>
      {gear && <input type="hidden" name="id" value={gear.id} />}
      <Field label="Name"><input name="name" required maxLength={80} defaultValue={gear?.name} autoComplete="off" /></Field>
      <Field label="Menge" as="div" hint={mode === "day" ? "Wird aufgerundet. An- und Abreisetag zählen mit. Obergrenze leer lassen, wenn es keine gibt." : undefined}>
        <Chips name="amountMode" options={[{ value: "fix", label: "Feste Menge" }, { value: "day", label: "Pro Tag" }]} value={[mode]} onChange={([m]) => setMode(m)} />
        <div className="row" style={{ marginTop: ".4rem" }}>
          <input name="amount" inputMode="decimal" required defaultValue={String(gear?.amount ?? 1).replace(".", ",")} aria-label={mode === "day" ? "Menge pro Tag" : "Menge"} />
          {mode === "day" && <input name="maxQty" inputMode="numeric" defaultValue={gear?.maxQty ?? ""} placeholder="höchstens" aria-label="Höchstens" />}
        </div>
      </Field>
      <Field label="Für wen?" as="div"><Chips name="scope" options={SCOPES} value={[scope]} onChange={([s]) => setScope(s)} /></Field>
      {persons ? (
        <Field label={scope === "once" ? "Nur wenn dabei ist" : "Eingrenzen"} as="div" hint={scope === "once" ? "Nichts gewählt bedeutet: immer. Beispiel: Buggy nur mit Baby oder Kleinkind." : "Nichts gewählt bedeutet: alle, die mitkommen."}>
          <Chips name="group" multi options={GROUPS.map((g) => ({ value: g.key, label: g.label }))} value={gear?.groups ?? []} />
          <Chips name="userId" multi options={opts.people.map((p) => ({ value: p.id, label: p.name }))} value={gear?.userIds ?? []} />
        </Field>
      ) : (
        <>
        <Field label="Tierart" as="div" hint="Nichts gewählt bedeutet: jedes Haustier.">
          <Chips name="species" multi options={Object.entries(SPECIES).map(([k, s]) => ({ value: k, label: `${s.emoji} ${s.label}` }))} value={gear?.species ?? []} />
        </Field>
        {opts.pets.length > 0 && (
          <Field label="Oder bestimmte Tiere" as="div" hint="Ist ein Tier gewählt, zählt die Tierart nicht.">
            <Chips name="petId" multi options={opts.pets.map((p) => ({ value: p.id, label: `${SPECIES[p.species]?.emoji ?? ""} ${p.name}`.trim() }))} value={gear?.petIds ?? []} />
            {/* archivierte Tiere nicht angezeigt, aber behalten: sonst gälte der Eintrag plötzlich für alle */}
            {gear?.petIds?.filter((id) => !opts.pets.some((p) => p.id === id)).map((id) => <input type="hidden" name="petId" value={id} key={id} />)}
          </Field>
        )}
        </>
      )}
      <Field label="Bei welcher Reiseart?" as="div">
        <label className="check" style={{ margin: 0 }}><input type="checkbox" name="always" checked={always} onChange={(e) => setAlways(e.target.checked)} /> Immer dabei (Grundausstattung)</label>
        {!always && <Chips name="typeId" multi options={opts.types.map((t) => ({ value: t.id, label: `${t.emoji ?? ""} ${t.name}`.trim() }))} value={gear?.typeIds ?? []} />}
      </Field>
      <label className="check"><input type="checkbox" name="overnight" defaultChecked={gear?.overnight ?? false} /> Nur bei Reisen mit Übernachtung</label>
      <Field label="Wann?" as="div"><Chips name="phase" options={PHASES.map((p) => ({ value: p.key, label: p.label }))} value={[gear?.phase ?? "pack"]} /></Field>
      <Field label="Nur bei Wetter vorschlagen" as="div" hint="Kommt dann nicht von allein auf die Liste, sondern als Vorschlag, sobald die Vorhersage passt.">
        <Chips<string> name="weather" options={[{ value: "", label: "Egal" }, ...WEATHERS.map((w) => ({ value: w.key, label: `${w.emoji} ${w.label}` }))]} value={[gear?.weather ?? ""]} />
      </Field>
      <Field label="Kategorie">
        <select name="categoryId" defaultValue={gear?.categoryId ?? ""}>
          <option value="">Ohne Kategorie</option>
          {opts.cats.map((c) => <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>)}
        </select>
      </Field>
      {opts.trips.length > 0 && <label className="check"><input type="checkbox" name="addToTrips" /> Auch in laufende Packlisten aufnehmen, wo es passt ({opts.trips.join(", ")})</label>}
    </ActionForm>
  );
}

type TypeFilter = "all" | "always" | "weather" | "none" | number;

export function GearView({ gear, opts }: { gear: GearRule[]; opts: GearOpts }) {
  const [q, setQ] = useState("");
  const [type, setType] = useState<TypeFilter>("all");
  const [who, setWho] = useState("");
  const [sel, setSel] = useState<number[]>([]);
  const [dlg, setDlg] = useState<"addType" | "removeType" | "category" | null>(null);
  const [edit, setEdit] = useState<GearRule | null>(null);
  const nameOf = (id: number) => opts.people.find((p) => p.id === id)?.name;
  const typeName = (id: number) => opts.types.find((t) => t.id === id)?.name;
  const orphan = (g: GearRule) => !g.always && !g.typeIds.length;
  const orphans = gear.filter(orphan).length;

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return gear.filter((g) =>
      (!needle || g.name.toLowerCase().includes(needle))
      && (type === "all" || (type === "always" ? g.always && !g.weather : type === "weather" ? !!g.weather : type === "none" ? !g.always && !g.typeIds.length : g.typeIds.includes(type)))
      && (!who || (who === "once" ? g.scope === "once" : who === "pet" ? g.scope === "pet" || g.scope === "pet_home"
        : who.startsWith("u") ? g.userIds.includes(Number(who.slice(1))) : g.scope === "each" && (!g.groups.length && !g.userIds.length || g.groups.includes(who as never)))),
    ).sort((a, b) => a.name.localeCompare(b.name, "de"));
  }, [gear, q, type, who]);
  const marked = sel.filter((id) => visible.some((g) => g.id === id)); // Verstecktes nie mit ändern
  const toggle = (id: number) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const sections = [...opts.cats.map((c) => ({ key: c.id as number | null, label: `${c.emoji ?? ""} ${c.name}` })), { key: null, label: "Ohne Kategorie" }];
  const done = () => { setSel([]); setDlg(null); };
  const pill = (v: TypeFilter, label: string) => <button type="button" key={String(v)} className={`pill${type === v ? " on" : ""}`} aria-pressed={type === v} onClick={() => setType(v)}>{label}</button>;

  return (
    <>
      <div className="bl-filter gearfilter">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍 Suchen" aria-label="Vorlagen durchsuchen" />
        <select value={who} onChange={(e) => setWho(e.target.value)} aria-label="Für wen">
          <option value="">Alle Empfänger</option>
          {GROUPS.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}
          <option value="once">Einmal für alle</option>
          <option value="pet">Haustiere</option>
          {opts.people.filter((p) => gear.some((g) => g.userIds.includes(p.id))).map((p) => <option key={p.id} value={`u${p.id}`}>Nur {p.name}</option>)}
        </select>
        <div className="gearpills">
          {pill("all", `Alle (${gear.length})`)}{pill("always", "Grundausstattung")}
          {opts.types.map((t) => pill(t.id, `${t.emoji ?? ""} ${t.name}`.trim()))}
          {pill("weather", "🌦️ Wettervorschläge")}{orphans > 0 && pill("none", `⚠️ Ohne Reiseart (${orphans})`)}
        </div>
      </div>
      <div className="scroll">
        {visible.length === 0 && <p className="empty">{gear.length ? "Keine Einträge gefunden." : "Noch keine Einträge. Mit „+ Eintrag“ legst du den ersten an."}</p>}
        <div className="list gearlist">
          {sections.map((s) => {
            const rows = visible.filter((g) => (opts.cats.some((c) => c.id === g.categoryId) ? g.categoryId : null) === s.key);
            if (!rows.length) return null;
            return (
              <section key={s.key ?? 0} aria-label={s.label}>
                <div className="catname">{s.label} <span className="hint">{rows.length}</span></div>
                {rows.map((g) => (
                  <div className="gearrow" key={g.id} data-gear={g.name}>
                    <input type="checkbox" checked={sel.includes(g.id)} onChange={() => toggle(g.id)} aria-label={`${g.name} markieren`} />
                    <button type="button" onClick={() => setEdit(g)} aria-label={`${g.name} bearbeiten`}>
                      <b>{g.name}</b>
                      <small>{amountText(g)}</small>
                      <small>{audienceText(g, nameOf, speciesLabel, (id) => opts.pets.find((p) => p.id === id)?.name)}</small>
                      <small>
                        {g.always ? "immer dabei" : g.typeIds.map(typeName).filter(Boolean).join(", ") || "⚠️ ohne Reiseart"}
                        {g.overnight && " · 🌙"}{g.phase !== "pack" && ` · ${PHASES.find((p) => p.key === g.phase)!.label}`}{g.weather && ` · ${WEATHERS.find((w) => w.key === g.weather)!.emoji}`}
                      </small>
                    </button>
                  </div>
                ))}
              </section>
            );
          })}
        </div>
        <p className="hint gearfoot">🌙 = nur bei Reisen mit Übernachtung. Fehlt etwas aus der Startvorlage? <ActionButton action={() => startTemplates(true)} className="link plain" keepOpen confirm="Fehlende Einträge der Startvorlage anlegen? Auch solche, die du gelöscht hast. Vorhandenes bleibt, wie es ist.">Startvorlage ergänzen</ActionButton></p>
      </div>
      {marked.length > 0 && (
        <div className="bl-bar gearbar">
          <span>{marked.length} markiert</span>
          <button type="button" className="btn small" onClick={() => setSel(visible.map((g) => g.id))}>Alle sichtbaren</button>
          <button type="button" className="btn small" onClick={() => setDlg("addType")}>Reiseart zuordnen …</button>
          <button type="button" className="btn small" onClick={() => setDlg("removeType")}>Reiseart entfernen …</button>
          <button type="button" className="btn small" onClick={() => setDlg("category")}>Kategorie …</button>
          <ActionButton action={async () => { const r = await deleteGear(marked); if ("ok" in r) done(); return r; }} className="btn small danger" keepOpen confirm={`${marked.length === 1 ? "1 Eintrag" : `${marked.length} Einträge`} aus den Vorlagen löschen? Bestehende Packlisten ändern sich nicht.`}>Löschen</ActionButton>
          <button type="button" className="btn small" onClick={() => setSel([])} aria-label="Markierung aufheben">✕</button>
        </div>
      )}
      {dlg && (
        <ModalShell title={dlg === "addType" ? "Reiseart zuordnen" : dlg === "removeType" ? "Reiseart entfernen" : "Kategorie setzen"} onClose={() => setDlg(null)}>
          <BulkPick options={dlg === "category" ? opts.cats : opts.types} withAlways={dlg === "addType"} hint={dlg === "removeType" ? "Einträge, die danach zu keiner Reiseart mehr gehören, stehen unter „Ohne Reiseart“." : dlg === "addType" ? "Einträge der Grundausstattung sind schon überall dabei und bleiben unverändert." : undefined}
            run={async (v) => { const r = await bulkGear(marked, v === 0 ? "always" : dlg, v); if ("ok" in r) done(); return r; }} />
        </ModalShell>
      )}
      {edit && <ModalShell title="Vorlagen-Eintrag" onClose={() => setEdit(null)}><GearForm gear={edit} opts={opts} /></ModalShell>}
    </>
  );
}

function BulkPick({ options, withAlways, hint, run }: { options: Meta[]; withAlways: boolean; hint?: string; run: (id: number) => Promise<Result> }) {
  const [err, setErr] = useState("");
  const [busy, start] = useSafeTransition();
  const go = (id: number) => start(async () => { const r = await run(id); setErr("error" in r ? r.error : ""); });
  return (
    <>
      <div className="picks">
        {options.map((o) => <button type="button" key={o.id} className="pickrow" disabled={busy} onClick={() => go(o.id)}><span className="pt"><b>{o.emoji} {o.name}</b></span></button>)}
        {withAlways && <button type="button" className="pickrow" disabled={busy} onClick={() => go(0)}><span className="pt"><b>⭐ Immer dabei</b><small>Zur Grundausstattung machen</small></span></button>}
      </div>
      {hint && <p className="hint">{hint}</p>}
      {err && <p className="form-error" role="alert">{err}</p>}
    </>
  );
}

/** Reisearten oder Kategorien verwalten: Reihenfolge, Name, Symbol, Löschen. */
export function MetaList({ kind, rows }: { kind: "type" | "category"; rows: (Meta & { used: number })[] }) {
  const [edit, setEdit] = useState<Meta | "new" | null>(null);
  const one = kind === "type" ? "Reiseart" : "Kategorie";
  const consequence = (r: { used: number }) => r.used === 0 ? "" : kind === "type"
    ? ` ${r.used === 1 ? "1 Eintrag verliert" : `${r.used} Einträge verlieren`} diese Zuordnung. Wer sonst zu keiner Reiseart gehört, steht danach unter „Ohne Reiseart“.`
    : ` ${r.used === 1 ? "1 Eintrag steht" : `${r.used} Einträge stehen`} danach ohne Kategorie da.`;
  return (
    <div className="list" style={{ padding: 0 }}>
      {rows.map((r, i) => (
        <div className="row-item metarow" key={r.id}>
          <span>{r.emoji} {r.name}</span><small className="hint">{r.used}</small>
          <span className="rowbtns">
            <ActionButton action={() => moveTripMeta(kind, r.id, -1)} className={`btn small${i === 0 ? " ghost" : ""}`} keepOpen>↑</ActionButton>
            <ActionButton action={() => moveTripMeta(kind, r.id, 1)} className={`btn small${i === rows.length - 1 ? " ghost" : ""}`} keepOpen>↓</ActionButton>
            <button type="button" className="btn small" aria-label={`${r.name} bearbeiten`} onClick={() => setEdit(r)}>✎</button>
            <ActionButton action={() => deleteTripMeta(kind, r.id)} className="btn small danger" keepOpen confirm={`${one} „${r.name}“ löschen?${consequence(r)}`}>✕</ActionButton>
          </span>
        </div>
      ))}
      <div><button type="button" className="btn primary small" onClick={() => setEdit("new")}>+ {one}</button></div>
      {edit && (
        <ModalShell title={edit === "new" ? `Neue ${one}` : edit.name} onClose={() => setEdit(null)}>
          <ActionForm action={(fd) => saveTripMeta(kind, fd)} submitLabel="Speichern">
            {edit !== "new" && <input type="hidden" name="id" value={edit.id} />}
            <Field label="Name"><input name="name" required maxLength={40} defaultValue={edit === "new" ? "" : edit.name} autoComplete="off" /></Field>
            <Field label="Symbol" as="div"><EmojiPicker name="emoji" defaultValue={edit === "new" ? "" : edit.emoji ?? ""} first={TRAVEL_EMOJIS} /></Field>
          </ActionForm>
        </ModalShell>
      )}
    </div>
  );
}
