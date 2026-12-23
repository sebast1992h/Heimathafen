"use client";
import { useEffect, useRef, useState } from "react";
import { ActionButton, ActionForm } from "./ActionForm";
import { CopyDialog } from "./CopyDialog";
import { CoursePicker } from "./CoursePicker";
import { ModalButton, useModalClose } from "./Modal";
import {
  addIngredientsToList, deleteMeal, deleteRecipe, pickerPrepare, pickerSearch, reloadRecipeImage, saveMeal, setMealCourse, uploadRecipeImage,
  type Prepared, type SearchResult,
} from "@/app/meal-actions";
import { MAIN_COURSE } from "@/lib/courses";
import type { ListOpt, RecipeInfo } from "@/lib/types";

type Stage = "view" | "pick" | "confirm" | "done";
type MealView = { id: number; title: string; emoji: string | null; leftover: boolean; course: string };
type Choice = { kind: string; recipeId?: number; slug?: string; url?: string; title?: string; mealieId?: string; hasImage?: boolean };

export function Thumb({ imageName, emoji, size = "md" }: { imageName: string | null; emoji: string | null; size?: "sm" | "md" | "lg" }) {
  return (
    <span className={`thumb ${size}`}>
      {imageName ? <img src={`/api/img/${imageName}`} alt="" loading="lazy" /> : <span>{emoji || "🍽️"}</span>}
    </span>
  );
}

const SOURCE = { mealie: "Aus Mealie", web: "Von einer Webseite", free: "Eigener Eintrag" } as const;

export function MealDialog(props: {
  mode: "meal" | "add" | "recipe"; date?: string; slot?: string; meal?: MealView | null; recipe?: RecipeInfo | null;
  course?: string; onAddCourse?: () => void; onBack?: () => void;
  canEdit: boolean; lists: ListOpt[]; defaultListId: number | null;
}) {
  const { mode, meal, recipe, lists } = props;
  const close = useModalClose();
  const [stage, setStage] = useState<Stage>(mode === "add" ? "pick" : mode === "meal" && !meal ? "pick" : "view");
  const [q, setQ] = useState("");
  const [res, setRes] = useState<SearchResult | null>(null);
  const [prep, setPrep] = useState<Prepared | null>(null);
  const [listOnly, setListOnly] = useState(false);
  const [yes, setYes] = useState(true);
  const [listId, setListId] = useState<number | null>(props.defaultListId ?? lists[0]?.id ?? null);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [course, setCourse] = useState(meal?.course ?? props.course ?? MAIN_COURSE);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const seq = useRef(0);

  useEffect(() => {
    if (stage !== "pick") return;
    const mine = ++seq.current;
    const t = setTimeout(async () => {
      const r = await pickerSearch(q);
      if (seq.current === mine && !("error" in r)) setRes(r);
    }, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [q, stage]);

  const listTitle = lists.find((l) => l.id === listId)?.title ?? "";
  const linked = !!lists.find((l) => l.id === listId)?.linked;

  function begin(p: Prepared, onlyList = false) {
    setPrep(p);
    setChecked(new Set(p.ingredients.map((_, i) => i)));
    setListOnly(onlyList);
    setYes(true);
    if (mode === "add" && !onlyList) {
      setNote(`„${p.title}“ ist gespeichert.${p.warning ? ` ${p.warning}` : ""}`);
      setStage("done");
    } else setStage("confirm");
  }

  async function choose(c: Choice) {
    setBusy(true);
    setError("");
    const p = await pickerPrepare(c);
    setBusy(false);
    if ("error" in p) setError(p.error);
    else begin(p);
  }

  const report = (r: { added: number; skipped: number }, prefix = "") =>
    `${prefix}${r.added} ${r.added === 1 ? "Zutat" : "Zutaten"} auf „${listTitle}“ gesetzt${r.skipped ? ` (${r.skipped} standen schon drauf)` : ""}.${linked && r.added ? " Bring! wird gleich aktualisiert." : ""}`;

  async function submit() {
    if (!prep) return;
    setBusy(true);
    setError("");
    const wantList = (listOnly || yes) && prep.ingredients.length > 0 && listId !== null;
    const r = listOnly
      ? await addIngredientsToList(prep.recipeId!, listId!, [...checked])
      : await saveMeal({ date: props.date!, slot: props.slot!, course, mealId: meal?.id, recipeId: prep.recipeId, leftover: prep.leftover, addToList: wantList, listId, indexes: [...checked] });
    setBusy(false);
    if ("error" in r) return setError(r.error);
    setNote(listOnly ? report(r) : wantList ? report(r, "Eingetragen. ") : "Eingetragen.");
    setStage("done");
  }

  const fromRecipe = (r: RecipeInfo): Prepared => ({
    recipeId: r.id, title: r.title, emoji: r.emoji, imageName: r.imageName, leftover: false, sourceUrl: r.sourceUrl, ingredients: r.ingredients,
  });

  const row = (key: string, imageName: string | null, emoji: string | null, title: string, badge: string, c: Choice) => (
    <button type="button" key={key} className="pickrow" disabled={busy} onClick={() => choose(c)}>
      <Thumb imageName={imageName} emoji={emoji} size="sm" />
      <span className="pt"><b>{title}</b><small>{badge}</small></span>
    </button>
  );

  const ingredientBox = (p: Prepared) => (
    <div className="ingr">
      {listOnly && <p className="lead" style={{ margin: 0 }}>Welche Zutaten sollen auf die Liste?</p>}
      <div className="chk-list">
        {p.ingredients.map((it, i) => (
          <label key={i} className="check">
            <input type="checkbox" checked={checked.has(i)} onChange={(e) => setChecked((s) => { const n = new Set(s); if (e.target.checked) n.add(i); else n.delete(i); return n; })} />
            <span>{it.name}{it.spec && <small className="hint"> · {it.spec}</small>}</span>
          </label>
        ))}
      </div>
    </div>
  );

  const listSelect = (
    <label className="field">
      <span className="lbl">Auf welche Liste?</span>
      <select value={listId ?? ""} onChange={(e) => setListId(Number(e.target.value))}>
        {lists.map((l) => <option key={l.id} value={l.id}>{l.title}{l.linked ? " (Bring!)" : ""}</option>)}
      </select>
      {linked && <small className="hint">Diese Liste ist mit Bring! verbunden, die Zutaten erscheinen dort ebenfalls.</small>}
    </label>
  );

  // ---------- Ansicht eines vorhandenen Gerichts oder Rezepts ----------
  if (stage === "view") {
    const title = recipe?.title ?? meal?.title ?? "";
    return (
      <div className="mealview">
        {props.onBack && <button type="button" className="btn small" style={{ marginBottom: ".6rem" }} onClick={props.onBack}>‹ Zurück zum Menü</button>}
        <div className="mv-head">
          <Thumb imageName={recipe?.imageName ?? null} emoji={recipe?.emoji ?? meal?.emoji ?? null} size="lg" />
          <div>
            <h3>{title}</h3>
            {recipe && <small className="hint">{SOURCE[recipe.source]}</small>}
            {recipe?.sourceUrl && (
              <p style={{ margin: ".3rem 0 0" }}><a className="link" href={recipe.sourceUrl} target="_blank" rel="noreferrer">{recipe.source === "mealie" ? "In Mealie öffnen" : "Zur Webseite"}</a></p>
            )}
          </div>
        </div>
        {mode === "meal" && meal && props.canEdit && (
          <CoursePicker value={course} onChange={setCourse} onCommit={async (v) => { const r = await setMealCourse(meal.id, v); if ("error" in r) setError(r.error); }} />
        )}
        {mode === "meal" && error && <p className="form-error" role="alert">{error}</p>}
        {recipe && recipe.ingredients.length > 0 && (
          <>
            <div className="sect">Zutaten</div>
            <ul className="ilist">{recipe.ingredients.map((it, i) => <li key={i}>{it.name}{it.spec && <small className="hint"> · {it.spec}</small>}</li>)}</ul>
            {lists.length > 0 && <button type="button" className="btn primary" onClick={() => begin(fromRecipe(recipe), true)}>Zutaten auf eine Liste setzen …</button>}
          </>
        )}
        {recipe && recipe.ingredients.length === 0 && <p className="hint">Zu diesem Rezept sind keine Zutaten hinterlegt.</p>}
        {props.canEdit && (
          <div className="actions" style={{ justifyContent: "flex-start", marginTop: "1.2rem" }}>
            {mode === "meal" && meal && (
              <>
                {props.onAddCourse && <button type="button" className="btn primary" onClick={props.onAddCourse}>+ Gang hinzufügen</button>}
                <button type="button" className="btn" onClick={() => setStage("pick")}>Anderes Gericht wählen</button>
                <ModalButton label="Kopieren …" title="Essen kopieren" className="btn"><CopyDialog mode="meal" fromDate={props.date!} fromSlot={props.slot} /></ModalButton>
                <ActionButton action={() => deleteMeal(meal.id)} className="btn danger">Aus dem Plan entfernen</ActionButton>
              </>
            )}
            {mode === "recipe" && recipe && (
              <>
                {recipe.source !== "free" && <ActionButton action={() => reloadRecipeImage(recipe.id)} className="btn" keepOpen>Bild neu laden</ActionButton>}
                <ActionButton action={() => deleteRecipe(recipe.id)} className="btn danger" confirm="Dieses Rezept löschen? Geplante Mahlzeiten bleiben erhalten.">Rezept löschen</ActionButton>
              </>
            )}
          </div>
        )}
        {props.canEdit && mode === "recipe" && recipe && (
          <ActionForm action={(fd) => uploadRecipeImage(recipe.id, fd)} submitLabel="Bild hochladen">
            <label className="field"><span className="lbl">Eigenes Bild</span><input type="file" name="image" accept="image/*" required /></label>
          </ActionForm>
        )}
      </div>
    );
  }

  // ---------- Auswahl ----------
  if (stage === "pick") {
    return (
      <div>
        {mode === "meal" && <CoursePicker value={course} onChange={setCourse} />}
        {props.onBack && !meal && <button type="button" className="btn small" style={{ marginBottom: ".6rem" }} onClick={props.onBack}>‹ Zurück zum Menü</button>}
        <input
          className="search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off"
          placeholder="Rezept suchen, Webadresse einfügen oder Gericht eintippen"
          aria-label="Gericht"
        />
        {error && <p className="form-error" role="alert">{error}</p>}
        {busy && <p className="hint">Einen Moment, das Rezept wird geladen …</p>}
        <div className="picks">
          {mode === "meal" && row("rest", null, "♻️", "Reste", "Von einem früheren Essen", { kind: "leftover" })}
          {res?.extra.map((x) => row(x.key, null, x.emoji, x.kind === "web" ? "Rezept von dieser Adresse übernehmen" : `„${x.title}“`, x.kind === "web" ? x.title : x.badge, { kind: x.kind, url: x.url, title: x.title }))}
          {res && res.saved.length > 0 && <div className="sect">Meine Rezepte</div>}
          {res?.saved.map((x) => row(x.key, x.imageName, x.emoji, x.title, x.badge, { kind: "saved", recipeId: x.recipeId }))}
          {res && res.mealie.length > 0 && <div className="sect">Aus Mealie</div>}
          {res?.mealie.map((x) => row(x.key, null, x.emoji, x.title, x.badge, { kind: "mealie", slug: x.slug, mealieId: x.mealieId, hasImage: x.hasImage, title: x.title }))}
          {res?.mealieState === "error" && <p className="form-error">Mealie: {res.mealieError}</p>}
          {res?.mealieState === "off" && <p className="hint">Mealie ist nicht verbunden. Das richtest du in der Verwaltung ein.</p>}
          {res && !res.saved.length && !res.mealie.length && !res.extra.length && res.mealieState !== "error" && <p className="hint">Nichts gefunden. Tippe einen Namen ein oder füge eine Webadresse ein.</p>}
        </div>
      </div>
    );
  }

  // ---------- Bestätigen ----------
  if (stage === "confirm" && prep) {
    const askable = prep.ingredients.length > 0 && lists.length > 0;
    return (
      <div>
        <div className="mv-head"><Thumb imageName={prep.imageName} emoji={prep.emoji} size="md" /><h3>{prep.title}</h3></div>
        {prep.warning && <p className="flash err" role="status">{prep.warning}</p>}
        {!listOnly && askable && (
          <fieldset className="ask">
            <legend>Zutaten auf die Einkaufsliste setzen?</legend>
            <div className="chips">
              <label className="opt"><input type="radio" name="addlist" checked={yes} onChange={() => setYes(true)} />Ja</label>
              <label className="opt"><input type="radio" name="addlist" checked={!yes} onChange={() => setYes(false)} />Nein</label>
            </div>
          </fieldset>
        )}
        {!listOnly && !askable && !prep.leftover && prep.ingredients.length === 0 && <p className="hint">Zu diesem Rezept sind keine Zutaten hinterlegt.</p>}
        {!listOnly && prep.ingredients.length > 0 && lists.length === 0 && <p className="hint">Lege unter „Listen“ eine Einkaufsliste an, dann kannst du Zutaten dorthin setzen.</p>}
        {(listOnly || (askable && yes)) && (
          <>
            {listSelect}
            {ingredientBox(prep)}
          </>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="actions">
          <button type="button" className="btn" onClick={() => setStage(listOnly ? "view" : "pick")} disabled={busy}>Zurück</button>
          <button type="button" className="btn primary" onClick={submit} disabled={busy}>{busy ? "Einen Moment …" : listOnly ? "Auf die Liste setzen" : "Eintragen"}</button>
        </div>
      </div>
    );
  }

  // ---------- Fertig ----------
  return (
    <div>
      <p className="lead">{note}</p>
      <div className="actions"><button type="button" className="btn primary" onClick={close}>Fertig</button></div>
    </div>
  );
}

