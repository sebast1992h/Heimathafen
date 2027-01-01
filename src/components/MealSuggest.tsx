"use client";
import Link from "next/link";
import { useState } from "react";
import { useModalClose } from "./Modal";
import { PlanShop } from "./PlanShop";
import type { ListOpt } from "@/lib/types";
import { applySuggestions, suggestMeals } from "@/app/suggest-actions";
import { dowLabel, fmtDM, isoWeekday } from "@/lib/dates";
import { CREATIVITY, GAPS, IDEAS, SLOT_KEYS, SLOT_LABEL, type Cell, type Creativity, type Options, type SlotKey, type Suggestion } from "@/lib/meal-suggest";
import { dishSymbol } from "@/lib/symbols";

export type SuggestSetup = { options: Options; prefs: string; lists: ListOpt[]; defaultListId: number | null; websearch: boolean };
const EMOJI: Record<SlotKey, string> = { breakfast: "☀️", lunch: "🍽️", dinner: "🌙" };
const id = (c: Cell) => `${c.date} ${c.slot}`;
const dayTitle = (d: string) => `${dowLabel(d)}, ${fmtDM(d)}`;

/** Essen vorschlagen lassen: für die gewählten Tage und Mahlzeiten, oder (`single`) ein paar Ideen für ein Feld. */
export function MealSuggest({ days = [], single, setup, onBack }: { days?: string[]; single?: Cell; setup: SuggestSetup; onBack?: () => void }) {
  const close = useModalClose();
  const [opts, setOpts] = useState(setup.options);
  const [picked, setPicked] = useState(days);
  const [items, setItems] = useState<Suggestion[] | null>(null);
  const [cells, setCells] = useState<Cell[]>([]);
  const [off, setOff] = useState<string[]>([]); // abgewählte Felder
  const [choice, setChoice] = useState(0); // bei einem Feld: der gewählte der drei
  const [seen, setSeen] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [added, setAdded] = useState<number[]>([]);
  const [shop, setShop] = useState(false);
  const set = (p: Partial<Options>) => setOpts({ ...opts, ...p });
  const weekend = !!single && isoWeekday(single.date) > 5;

  async function run(what: "all" | Cell) {
    setBusy(what === "all" ? "all" : id(what));
    setError("");
    const r = await suggestMeals(single ? { days: [], options: opts, single, exclude: seen }
      : what === "all" ? { days: picked, options: opts }
      : { days: [], options: opts, replace: what, exclude: seen });
    setBusy(null);
    if ("error" in r) return setError(r.error);
    setSeen([...seen, ...r.items.map((i) => i.title)]);
    if (what === "all" || single) {
      setItems(r.items);
      setCells(r.cells);
      setOff(r.items.filter((i) => i.warning).map(id));
      setChoice(Math.max(0, r.items.findIndex((i) => !i.warning)));
    } else {
      const next = r.items[0];
      setItems([...(items ?? []).filter((i) => id(i) !== id(next)), next]);
      setOff(next.warning ? [...off.filter((k) => k !== id(next)), id(next)] : off.filter((k) => k !== id(next)));
    }
  }

  const chosen = !items ? [] : single ? items.slice(choice, choice + 1) : items.filter((i) => !off.includes(id(i)));

  async function apply() {
    setBusy("apply");
    setError("");
    const r = await applySuggestions(chosen);
    setBusy(null);
    if ("error" in r) return setError(r.error);
    setAdded(r.ids);
    setDone(`${r.added} ${r.added === 1 ? "Gericht" : "Gerichte"} eingeplant${r.skipped ? `, ${r.skipped} übersprungen (Feld inzwischen belegt)` : ""}.`);
  }

  if (shop) return <PlanShop source={{ ids: added }} lists={setup.lists} defaultListId={setup.defaultListId} />;

  if (done) {
    return (
      <div className="donebox">
        <div className="big" aria-hidden>✅</div>
        <p className="lead">{done}</p>
        <div className="actions" style={{ justifyContent: "center" }}>
          {added.length > 0 && setup.lists.length > 0 && <button type="button" className="btn primary" onClick={() => setShop(true)}>🛒 Zutaten einkaufen</button>}
          <button type="button" className={added.length && setup.lists.length ? "btn" : "btn primary"} onClick={close}>Fertig</button>
        </div>
      </div>
    );
  }

  const errorLine = error && <p className="form-error" role="alert">{error}</p>;

  if (!items) {
    const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
    return (
      <div className="suggest">
        {onBack && <button type="button" className="btn small" style={{ marginBottom: ".6rem" }} onClick={onBack}>‹ Zurück</button>}
        {single && <p className="hint">Es geht nur um dieses eine Feld. Für mehrere Tage gibt es „✨ Vorschlagen“ oben im Essensplan.</p>}
        {!single && (
          <>
            <div className="field" role="group" aria-label="Mahlzeiten">
              <span className="lbl">Mahlzeiten</span>
              <div className="slotpick">
                {SLOT_KEYS.map((s) => (
                  <button type="button" key={s} aria-pressed={opts.slots.includes(s)} onClick={() => set({ slots: toggle(opts.slots, s) })}>
                    <span aria-hidden="true">{EMOJI[s]}</span><b>{SLOT_LABEL[s]}</b>
                  </button>
                ))}
              </div>
            </div>
            <div className="field" role="group" aria-label="Tage">
              <span className="lbl">Tage</span>
              <div className="chips">
                {days.map((d) => <button type="button" key={d} className="chip" aria-pressed={picked.includes(d)} onClick={() => setPicked(toggle(picked, d))}>{dayTitle(d)}</button>)}
              </div>
              <small className="hint">Vorgeschlagen wird nur für Felder, in denen noch nichts steht.</small>
            </div>
          </>
        )}
        <div className="field" role="group" aria-label="Kreativität">
          <span className="lbl">Kreativität</span>
          <div className="chips">
            {(Object.keys(CREATIVITY) as Creativity[]).map((k) => <button type="button" key={k} className="chip" aria-pressed={opts.creativity === k} onClick={() => set({ creativity: k })}>{CREATIVITY[k]}</button>)}
          </div>
        </div>
        {single ? (
          <label className="check">
            <input type="checkbox" checked={weekend ? opts.quickWeekend : opts.quickWeek} onChange={(e) => set(weekend ? { quickWeekend: e.target.checked } : { quickWeek: e.target.checked })} />
            <span>Nur schnelle Gerichte (bis 30 Min.)</span>
          </label>
        ) : (
          <div className="field" role="group" aria-label="Schnell kochen">
            <span className="lbl">Schnell kochen (bis 30 Min.) an</span>
            <div className="chips">
              <button type="button" className="chip" aria-pressed={opts.quickWeek} onClick={() => set({ quickWeek: !opts.quickWeek })}>Montag bis Freitag</button>
              <button type="button" className="chip" aria-pressed={opts.quickWeekend} onClick={() => set({ quickWeekend: !opts.quickWeekend })}>Wochenende</button>
            </div>
            <small className="hint">Welche Tage geplant werden, wählst du oben unter „Tage“.</small>
          </div>
        )}
        {single && (
          <div className="field" role="group" aria-label="Wie viele Ideen?">
            <span className="lbl">Wie viele Ideen?</span>
            <div className="chips">
              {IDEAS.map((n) => <button type="button" key={n} className="chip" aria-pressed={opts.ideas === n} onClick={() => set({ ideas: n })}>{n}</button>)}
            </div>
          </div>
        )}
        <label className="field">
          <span className="lbl">Abwechslung mittags und abends</span>
          <select value={opts.gapWeeks} onChange={(e) => set({ gapWeeks: Number(e.target.value) })}>
            {GAPS.map((g) => <option key={g} value={g}>{g === 0 ? "Darf sich wiederholen" : `Nichts aus den letzten ${g === 1 ? "7 Tagen" : `${g} Wochen`}`}</option>)}
          </select>
        </label>
        <label className="field">
          <span className="lbl">Wunsch für diesmal</span>
          <input type="text" value={opts.wish} maxLength={200} placeholder="z. B. Zucchini müssen weg" onChange={(e) => set({ wish: e.target.value })} />
        </label>
        <p className="hint">Dauerhaft: {setup.prefs}. <Link className="link" href="/verwaltung?tab=essen" onClick={close}>Ändern</Link></p>
        <p className="hint">An den KI-Anbieter gehen Gerichtnamen aus eurem Plan und die Vorlieben, keine Namen von Personen.</p>
        {errorLine}
        <div className="stickyfoot">
          <button type="button" className="btn primary" disabled={busy !== null || (!single && (!picked.length || !opts.slots.length))} onClick={() => run("all")}>
            {busy ? "Die KI überlegt …" : single ? (opts.ideas === 1 ? "Eine Idee holen" : `${opts.ideas} Ideen holen`) : "Vorschläge holen"}
          </button>
        </div>
      </div>
    );
  }

  const body = (s: Suggestion) => (
    <span className="stext">
      <b>{dishSymbol(s.title)} {s.title}</b>
      <small>{[s.known ? "Schon mal geplant" : "Neu", s.reason].filter(Boolean).join(" · ")}</small>
      {s.warning && <small className="swarn">⚠️ {s.warning}</small>}
      {!s.known && s.ingredients.length > 0 && <small>{s.ingredients.map((i) => i.name).join(", ")}</small>}
    </span>
  );
  const allergyHint = setup.prefs.includes("ohne ") && <p className="hint">Die KI kann sich irren. Bei Allergien Zutaten und Packungen selbst prüfen.</p>;

  return (
    <form data-guard onSubmit={(e) => e.preventDefault()} className="suggest">
      {single ? (
        <div role="radiogroup" aria-label="Vorschläge">
          {items.map((s, i) => (
            <label key={s.title} className="srow"><input type="radio" name="idea" checked={choice === i} onChange={() => setChoice(i)} />{body(s)}</label>
          ))}
        </div>
      ) : (
        [...new Set(cells.map((c) => c.date))].map((date) => {
          const here = cells.filter((c) => c.date === date);
          const keys = here.map(id).filter((k) => items.some((i) => id(i) === k));
          const all = keys.length > 0 && keys.every((k) => !off.includes(k));
          return (
            <fieldset key={date} className="sday">
              <legend>
                <label><input type="checkbox" checked={all} disabled={!keys.length} onChange={() => setOff(all ? [...off, ...keys] : off.filter((k) => !keys.includes(k)))} /> {dayTitle(date)}</label>
              </legend>
              {here.map((c) => {
                const s = items.find((i) => id(i) === id(c));
                return (
                  <div key={c.slot} className="srow">
                    <label>
                      <input type="checkbox" disabled={!s} checked={!!s && !off.includes(id(c))} onChange={() => setOff(off.includes(id(c)) ? off.filter((k) => k !== id(c)) : [...off, id(c)])} />
                      <span className="sslot" aria-label={SLOT_LABEL[c.slot]} title={SLOT_LABEL[c.slot]}>{EMOJI[c.slot]}</span>
                      {s ? body(s) : <span className="stext"><small>Kein passender Vorschlag</small></span>}
                    </label>
                    <button type="button" className="btn small" disabled={busy !== null} aria-label={`Anderen Vorschlag für ${SLOT_LABEL[c.slot]} am ${dayTitle(date)}`} onClick={() => run(c)}>
                      {busy === id(c) ? "…" : "↻"}
                    </button>
                  </div>
                );
              })}
            </fieldset>
          );
        })
      )}
      {allergyHint}
      {errorLine}
      <div className="stickyfoot">
        <button type="button" className="btn primary" disabled={busy !== null || !chosen.length} onClick={apply}>
          {busy === "apply" ? "Einen Moment …" : !chosen.length ? "Nichts ausgewählt" : `${chosen.length} ${chosen.length === 1 ? "Gericht" : "Gerichte"} übernehmen`}
        </button>
        <span>
          {single && <button type="button" className="linkbtn" disabled={busy !== null} onClick={() => run("all")}>{busy === id(single) || busy === "all" ? "Die KI überlegt …" : opts.ideas === 1 ? "Eine andere" : "Andere Ideen"}</button>}
          <button type="button" className="linkbtn" disabled={busy !== null} onClick={() => setItems(null)}>Einstellungen ändern</button>
        </span>
      </div>
    </form>
  );
}
