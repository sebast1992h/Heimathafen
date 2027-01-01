"use client";
import { renderSVG } from "uqr";
import { useEffect, useRef, useState } from "react";
import { ActionButton, ActionForm } from "./ActionForm";
import { CopyDialog } from "./CopyDialog";
import { MealSuggest, type SuggestSetup } from "./MealSuggest";
import { Rating } from "./Rating";
import { RecipeFind } from "./RecipeFind";
import { CoursePicker } from "./CoursePicker";
import { ShoppingInput } from "./ShoppingInput";
import { DishTiles } from "./DishTiles";
import { ShoppingTiles, type ShopTile } from "./ShoppingTiles";
import { dishSymbol } from "@/lib/symbols";
import { ModalButton, useModalClose } from "./Modal";
import {
  addIngredientsToList, deleteMeal, deleteRecipe, pickerPrepare, pickerSearch, reloadRecipeImage, saveMeal, setMealCourse, setRecipeExtras, uploadRecipeImage,
  type Prepared, type SearchResult,
} from "@/app/meal-actions";
import { MAIN_COURSE } from "@/lib/courses";
import type { SlotKey } from "@/lib/meal-suggest";
import type { Ingredient } from "@/lib/ingredients";
import { mergeItems, parseLine } from "@/lib/shopping-line";
import { useSafeTransition } from "@/lib/use-safe-transition";
import type { ListOpt, RecipeInfo } from "@/lib/types";

type Stage = "view" | "pick" | "shop" | "done";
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

/** Der Weg zum Rezept: ein Tipp. Am Wanddisplay zusätzlich als QR-Code fürs Handy. */
function RecipeLink({ url, source, isDisplay }: { url: string; source: RecipeInfo["source"]; isDisplay: boolean }) {
  return (
    <>
      <a className="bigrow main" href={url} target="_blank" rel="noreferrer">
        <span className="i">📖</span><span><b>Rezept öffnen</b><small>{source === "mealie" ? "in Mealie" : "auf der Webseite"}</small></span><span className="go" aria-hidden>↗</span>
      </a>
      {isDisplay && (
        <figure className="qr">
          {/* renderSVG zeichnet nur Kästchen, die Adresse steht nicht als Text darin */}
          <div role="img" aria-label="QR-Code zum Rezept" dangerouslySetInnerHTML={{ __html: renderSVG(url, { border: 2 }) }} />
          <figcaption>Oder mit dem Handy scannen</figcaption>
        </figure>
      )}
    </>
  );
}

export function MealDialog(props: {
  mode: "meal" | "add" | "recipe"; date?: string; slot?: string; meal?: MealView | null; recipe?: RecipeInfo | null;
  course?: string; onAddCourse?: () => void; onBack?: () => void;
  canEdit: boolean; isDisplay: boolean; lists: ListOpt[]; defaultListId: number | null; tiles: RecipeInfo[]; symbols: Record<string, string>; suggest?: SuggestSetup | null;
}) {
  const { mode, meal, recipe, lists } = props;
  const close = useModalClose();
  const [stage, setStage] = useState<Stage>(mode === "add" ? "pick" : mode === "meal" && !meal ? "pick" : "view");
  const [q, setQ] = useState("");
  const [res, setRes] = useState<SearchResult | null>(null);
  const [prep, setPrep] = useState<Prepared | null>(null);
  const [listOnly, setListOnly] = useState(false);
  const [shopTiles, setShopTiles] = useState<ShopTile[]>([]);
  const [draft, setDraft] = useState("");
  const [remember, setRemember] = useState(false);
  const [newExtras, setNewExtras] = useState<Ingredient[]>([]); // in der Ansicht dazu gemerkt
  const [newDraft, setNewDraft] = useState("");
  const [adding, setAdding] = useState(false);
  const [listId, setListId] = useState<number | null>(props.defaultListId ?? lists[0]?.id ?? null);
  const [menu, setMenu] = useState(false);
  const [open, setOpen] = useState<"course" | "recipe" | "extras" | null>(null);
  const [finished, setFinished] = useState<"meal" | "list">("meal");
  const [busy, start] = useSafeTransition();
  const [course, setCourse] = useState(meal?.course ?? props.course ?? MAIN_COURSE);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const seq = useRef(0);
  const [idea, setIdea] = useState(false);

  useEffect(() => {
    if (stage !== "pick" || (mode === "meal" && !q.trim())) return; // ohne Eingabe stehen die Kacheln da
    const mine = ++seq.current;
    const t = setTimeout(async () => {
      const r = await pickerSearch(q);
      if (seq.current === mine && !("error" in r)) setRes(r);
    }, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [q, stage, mode]);

  const listTitle = lists.find((l) => l.id === listId)?.title ?? "";
  const linked = !!lists.find((l) => l.id === listId)?.linked;

  /** Schritt "Was fehlt?" öffnen; `onlyList`, wenn er nachträglich aus der Ansicht kommt. */
  function shop(p: Prepared, onlyList: boolean) {
    const seen = new Set<string>();
    const next: ShopTile[] = [];
    for (const [list, kind] of [[p.ingredients, "ing"], [p.extras, "kept"], [p.bought, "bought"]] as const) {
      for (const it of list) {
        const key = it.name.trim().toLowerCase();
        if (!key || seen.has(key)) continue;
        seen.add(key);
        next.push({ ...it, kind, on: kind !== "bought" });
      }
    }
    setPrep(p);
    setShopTiles(next);
    setDraft("");
    setRemember(false);
    setListOnly(onlyList);
    setError("");
    setStage("shop");
  }

  function choose(c: Choice) {
    setError("");
    start(async () => {
      const p = await pickerPrepare(c);
      if ("error" in p) return setError(p.error);
      const warning = p.warning ? ` ${p.warning}` : "";
      if (mode === "add") {
        setNote(`„${p.title}“ ist gespeichert.${warning}`);
        return setStage("done");
      }
      // Erst ist das Essen eingetragen, dann kommt die Frage nach dem Einkauf
      const r = await saveMeal({ date: props.date!, slot: props.slot!, course, mealId: meal?.id, recipeId: p.recipeId, leftover: p.leftover });
      if ("error" in r) return setError(r.error);
      if (p.leftover || !lists.length) {
        setNote(`Eingetragen.${warning}${!p.leftover ? " Für den Einkauf legst du unter „Listen“ eine Liste an." : ""}`);
        setStage("done");
      } else shop(p, false);
    });
  }

  // Zutaten gehen über ihre Position im Rezept, alles andere mit Namen und Menge
  const checked = prep ? prep.ingredients.flatMap((it, i) => (shopTiles.some((t) => t.kind === "ing" && t.on && t.name === it.name) ? [i] : [])) : [];
  const extras = mergeItems(shopTiles.filter((t) => t.on && t.kind !== "ing"), parseLine(draft));
  const total = checked.length + extras.length;
  const rememberable = draft.trim() !== "" || shopTiles.some((t) => t.on && (t.kind === "own" || t.kind === "bought"));

  function submit() {
    if (!prep || listId === null) return;
    setError("");
    start(async () => {
      const r = await addIngredientsToList(prep.recipeId, listId, checked, extras, remember && rememberable);
      if ("error" in r) return setError(r.error);
      setNote(`${r.added} ${r.added === 1 ? "Sache" : "Sachen"} auf „${listTitle}“ gesetzt${r.skipped ? ` (${r.skipped} ${r.skipped === 1 ? "stand" : "standen"} schon drauf)` : ""}.${linked && r.added ? " Bring! wird gleich aktualisiert." : ""}`);
      setFinished("list");
      setStage("done");
    });
  }

  const fromRecipe = (r: RecipeInfo): Prepared => ({
    recipeId: r.id, title: r.title, emoji: r.emoji, imageName: r.imageName, leftover: false, sourceUrl: r.sourceUrl, ingredients: r.ingredients, extras: r.extras, bought: r.bought,
  });

  const row = (key: string, imageName: string | null, emoji: string | null, title: string, badge: string, c: Choice) => (
    <button type="button" key={key} className="pickrow" disabled={busy} onClick={() => choose(c)}>
      <Thumb imageName={imageName} emoji={emoji} size="sm" />
      <span className="pt"><b>{title}</b><small>{badge}</small></span>
    </button>
  );

  const listSelect = (
    <label className="field">
      <span className="lbl">Auf welche Liste?</span>
      <select value={listId ?? ""} onChange={(e) => setListId(Number(e.target.value))}>
        {lists.map((l) => <option key={l.id} value={l.id}>{l.title}{l.linked ? " (Bring!)" : ""}</option>)}
      </select>
      {linked && <small className="hint">Diese Liste ist mit Bring! verbunden, die Sachen erscheinen dort ebenfalls.</small>}
    </label>
  );

  const remembered = (recipe: RecipeInfo) => (
          <>
            <div className="sect">Gemerkt für den Einkauf</div>
            {recipe.extras.length > 0 && (
              <ul className="shopchips">
                {recipe.extras.map((it) => (
                  <li key={it.name}>
                    <span>{it.name}{it.spec && <small> · {it.spec}</small>}</span>
                    {props.canEdit && (
                      <button type="button" disabled={busy} aria-label={`${it.name} nicht mehr merken`}
                        onClick={() => start(async () => { const r = await setRecipeExtras(recipe.id, recipe.extras.filter((x) => x.name !== it.name)); if ("error" in r) setError(r.error); })}>✕</button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {props.canEdit && !adding && <button type="button" className="btn small" style={{ marginBottom: ".8rem" }} onClick={() => setAdding(true)}>+ Etwas merken</button>}
            {props.canEdit && adding && <ShoppingInput items={newExtras} onItems={setNewExtras} draft={newDraft} onDraft={setNewDraft} />}
            {props.canEdit && adding && (newExtras.length > 0 || newDraft.trim()) && (
              <button type="button" className="btn small" disabled={busy} onClick={() => start(async () => {
                const r = await setRecipeExtras(recipe.id, mergeItems(recipe.extras, mergeItems(newExtras, parseLine(newDraft))));
                if ("error" in r) return setError(r.error);
                setNewExtras([]);
                setNewDraft("");
                setAdding(false);
              })}>Merken</button>
            )}
          </>
  );

  const emptyPrep = (): Prepared => ({ recipeId: null, title: meal?.title ?? "", emoji: meal?.emoji ?? null, imageName: null, leftover: true, sourceUrl: null, ingredients: [], extras: [], bought: [] });

  // ---------- Geplantes Gericht ----------
  if (stage === "view" && mode === "meal" && meal) {
    const title = recipe?.title ?? meal.title;
    const known = [recipe?.ingredients.length ? `${recipe.ingredients.length} Zutaten` : "", recipe?.extras.length ? `${recipe.extras.length} Gemerktes` : ""].filter(Boolean).join(" und ");
    return (
      <div>
        {props.onBack && <button type="button" className="btn small" style={{ marginBottom: ".6rem" }} onClick={props.onBack}>‹ Zurück zum Menü</button>}
        <div className="mcard-top">
          <Thumb imageName={recipe?.imageName ?? null} emoji={recipe?.emoji ?? meal.emoji} size="lg" />
          <div>
            <h3>{title}</h3>
            {props.canEdit
              ? <button type="button" className="coursebtn" aria-expanded={open === "course"} onClick={() => setOpen(open === "course" ? null : "course")}>{course || "Eigener Gang"} ▾</button>
              : <small className="hint">{meal.course}</small>}
          </div>
          {props.canEdit && <button type="button" className="x" aria-label="Mehr" aria-expanded={menu} onClick={() => setMenu(!menu)}>⋯</button>}
        </div>
        {menu && (
          <div className="mmenu">
            <button type="button" className="btn small" onClick={() => setStage("pick")}>Anderes Gericht wählen</button>
            {props.onAddCourse && <button type="button" className="btn small" onClick={props.onAddCourse}>+ Gang hinzufügen</button>}
            <ModalButton label="Kopieren …" title="Essen kopieren" className="btn small"><CopyDialog mode="meal" fromDate={props.date!} fromSlot={props.slot} /></ModalButton>
            {recipe && <button type="button" className="btn small" onClick={() => { setOpen("extras"); setMenu(false); }}>Gemerktes ändern</button>}
            <ActionButton action={() => deleteMeal(meal.id)} className="btn small danger">Aus dem Plan entfernen</ActionButton>
          </div>
        )}
        {recipe && !meal.leftover && props.canEdit && !props.isDisplay && <Rating key={recipe.id} recipeId={recipe.id} rating={recipe.rating} />}
        {open === "course" && (
          <CoursePicker value={course} onChange={setCourse} onCommit={async (v) => { const r = await setMealCourse(meal.id, v); if ("error" in r) setError(r.error); }} />
        )}
        {recipe?.sourceUrl && <RecipeLink url={recipe.sourceUrl} source={recipe.source} isDisplay={props.isDisplay} />}
        {recipe && !meal.leftover && props.suggest?.websearch && <RecipeFind key={`f${recipe.id}`} recipeId={recipe.id} source={recipe.source} />}
        {lists.length > 0 && (
          <button type="button" className="bigrow main" onClick={() => shop(recipe ? fromRecipe(recipe) : emptyPrep(), true)}>
            <span className="i">🛒</span><span><b>Einkaufen</b>{known && <small>{known}</small>}</span><span className="go" aria-hidden>›</span>
          </button>
        )}
        {recipe && recipe.ingredients.length > 0 && (
          <>
            <button type="button" className="bigrow" aria-expanded={open === "recipe"} onClick={() => setOpen(open === "recipe" ? null : "recipe")}>
              <span className="i">🧾</span><span><b>Zutaten</b><small>{SOURCE[recipe.source]}</small></span><span className="go" aria-hidden>{open === "recipe" ? "▾" : "›"}</span>
            </button>
            {open === "recipe" && (
              <div>
                <ul className="ilist">{recipe.ingredients.map((it, i) => <li key={i}>{it.name}{it.spec && <small className="hint"> · {it.spec}</small>}</li>)}</ul>
              </div>
            )}
          </>
        )}
        {recipe && open === "extras" && props.canEdit && remembered(recipe)}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="actions"><button type="button" className="btn primary" onClick={close}>Fertig</button></div>
      </div>
    );
  }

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
          </div>
        </div>
        {recipe && props.canEdit && !props.isDisplay && <Rating key={recipe.id} recipeId={recipe.id} rating={recipe.rating} />}
        {recipe?.sourceUrl && <RecipeLink url={recipe.sourceUrl} source={recipe.source} isDisplay={props.isDisplay} />}
        {recipe && props.suggest?.websearch && <RecipeFind key={`f${recipe.id}`} recipeId={recipe.id} source={recipe.source} />}
        {recipe && recipe.ingredients.length > 0 && (
          <>
            <div className="sect">Zutaten</div>
            <ul className="ilist">{recipe.ingredients.map((it, i) => <li key={i}>{it.name}{it.spec && <small className="hint"> · {it.spec}</small>}</li>)}</ul>
          </>
        )}
        {recipe && recipe.ingredients.length === 0 && recipe.source !== "free" && <p className="hint">Zu diesem Rezept sind keine Zutaten hinterlegt.</p>}
        {recipe && (recipe.extras.length > 0 || props.canEdit) && remembered(recipe)}
        {error && <p className="form-error" role="alert">{error}</p>}
        {lists.length > 0 && (
          <div className="actions" style={{ justifyContent: "flex-start" }}>
            <button type="button" className="btn primary" onClick={() => shop(recipe ? fromRecipe(recipe) : emptyPrep(), true)}>Einkaufen …</button>
          </div>
        )}
        {props.canEdit && (
          <div className="actions" style={{ justifyContent: "flex-start", marginTop: "1.2rem" }}>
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
    if (idea && props.suggest) return <MealSuggest single={{ date: props.date!, slot: props.slot as SlotKey }} setup={props.suggest} onBack={() => setIdea(false)} />;
    return (
      <div>
        {mode === "meal" && <><p className="stephead" style={{ margin: "0 0 .5rem" }}>Was gibt’s?</p><div className="steps" aria-hidden><i className="on" /><i /></div></>}
        {props.onBack && !meal && <button type="button" className="btn small" style={{ marginBottom: ".6rem" }} onClick={props.onBack}>‹ Zurück zum Menü</button>}
        <input
          className="search" autoFocus={mode === "add"} value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off"
          placeholder={mode === "meal" ? "Suchen, neu eintippen oder Webadresse" : "Rezept suchen, Webadresse einfügen oder Gericht eintippen"}
          aria-label="Gericht"
        />
        {mode === "meal" && props.suggest && !meal && !props.onBack && !q.trim() && (
          <button type="button" className="btn small" style={{ margin: ".5rem 0" }} onClick={() => setIdea(true)}>✨ Vorschlagen lassen</button>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
        {busy && <p className="hint">Einen Moment, das Rezept wird geladen …</p>}
        {mode === "meal" && !q.trim() ? (
          <DishTiles dishes={props.tiles} busy={busy} onDish={(recipeId) => choose({ kind: "saved", recipeId })} onRest={() => choose({ kind: "leftover" })} />
        ) : <div className="picks">
          {res?.extra.map((x) => row(x.key, null, x.emoji, x.kind === "web" ? "Rezept von dieser Adresse übernehmen" : `„${x.title}“`, x.kind === "web" ? x.title : x.badge, { kind: x.kind, url: x.url, title: x.title }))}
          {res && res.saved.length > 0 && <div className="sect">Meine Rezepte</div>}
          {res?.saved.map((x) => row(x.key, x.imageName, x.emoji, x.title, x.badge, { kind: "saved", recipeId: x.recipeId }))}
          {res && res.mealie.length > 0 && <div className="sect">Aus Mealie</div>}
          {res?.mealie.map((x) => row(x.key, null, x.emoji, x.title, x.badge, { kind: "mealie", slug: x.slug, mealieId: x.mealieId, hasImage: x.hasImage, title: x.title }))}
          {res?.mealieState === "error" && <p className="form-error">Mealie: {res.mealieError}</p>}
          {res?.mealieState === "off" && <p className="hint">Mealie ist nicht verbunden. Das richtest du in der Verwaltung ein.</p>}
          {res && !res.saved.length && !res.mealie.length && !res.extra.length && res.mealieState !== "error" && <p className="hint">Nichts gefunden. Tippe einen Namen ein oder füge eine Webadresse ein.</p>}
        </div>}
      </div>
    );
  }

  // ---------- Einkauf ----------
  if (stage === "shop" && prep) {
    return (
      <div>
        <div className="mcard-top">
          <Thumb imageName={prep.imageName} emoji={dishSymbol(prep.title, prep.emoji)} size="md" />
          <div><h3>Was fehlt?</h3><small className="hint">{prep.title}{!listOnly && " · ist eingetragen"}</small></div>
        </div>
        {!listOnly && <div className="steps" aria-hidden><i className="on" /><i className="on" /></div>}
        {prep.warning && <p className="flash err" role="status">{prep.warning}</p>}
        {listSelect}
        <ShoppingTiles tiles={shopTiles} onTiles={setShopTiles} draft={draft} onDraft={setDraft} symbols={props.symbols} canEdit={props.canEdit} />
        {prep.recipeId !== null && props.canEdit && rememberable && (
          <label className="check"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /><span>Beim Gericht merken</span></label>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="stickyfoot">
          <button type="button" className="btn primary" onClick={submit} disabled={busy || total === 0}>
            {busy ? "Einen Moment …" : total === 0 ? "Auf die Liste" : `${total} ${total === 1 ? "Sache" : "Sachen"} auf die Liste`}
          </button>
          <button type="button" className="linkbtn" onClick={() => (listOnly ? setStage("view") : close())} disabled={busy}>{listOnly ? "Zurück" : "Ohne Einkauf fertig"}</button>
        </div>
      </div>
    );
  }

  // ---------- Fertig ----------
  return (
    <div className="donebox">
      <div className="big" aria-hidden>✅</div>
      {mode === "meal" && <h3>{finished === "list" ? "Auf der Liste" : "Eingeplant"}</h3>}
      <p className="lead">{note}</p>
      <div className="actions" style={{ justifyContent: "center" }}>
        {mode === "meal" && !listOnly && props.canEdit && props.onAddCourse && <button type="button" className="btn" onClick={props.onAddCourse}>Noch ein Gang dazu</button>}
        <button type="button" className="btn primary" onClick={close}>Fertig</button>
      </div>
    </div>
  );
}
