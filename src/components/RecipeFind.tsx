"use client";
import { useState } from "react";
import { attachRecipe, findRecipes } from "@/app/suggest-actions";
import type { Found } from "@/lib/recipe-search";
import { useSafeTransition } from "@/lib/use-safe-transition";

/** „Rezept finden“: sucht auf Knopfdruck Rezeptseiten, die gewählte wird beim Gericht gemerkt. */
export function RecipeFind({ recipeId, source }: { recipeId: number; source: "mealie" | "web" | "free" }) {
  const [items, setItems] = useState<Found[] | null>(null);
  const [error, setError] = useState("");
  const [busy, start] = useSafeTransition();
  if (source === "mealie") return null;

  const search = () => {
    setError("");
    start(async () => {
      const r = await findRecipes(recipeId);
      if ("error" in r) setError(r.error);
      else setItems(r.items);
    });
  };

  return (
    <div className="recipefind">
      {!items && (
        <button type="button" className="btn small" style={{ marginBottom: ".6rem" }} disabled={busy} onClick={search}>
          {busy ? "Suche läuft …" : source === "web" ? "Anderes Rezept suchen" : "🔎 Rezept finden"}
        </button>
      )}
      {items && (
        <>
          <div className="sect">Gefundene Rezepte</div>
          <ul className="found">
            {items.map((i) => (
              <li key={i.url}>
                {i.image ? <img src={i.image} alt="" /> : <span className="noimg" aria-hidden>🍽️</span>}
                <div>
                  <b>{i.title}</b>
                  <small className="hint">{i.site} · {i.ingredients} Zutaten</small>
                  {i.warning && <small className="form-error" style={{ display: "block" }}>{i.warning}</small>}
                  <div className="acts">
                    <button type="button" className="btn small" disabled={busy} onClick={() => start(async () => {
                      const r = await attachRecipe(recipeId, i.url);
                      if ("error" in r) setError(r.error);
                      else setItems(null);
                    })}>Nehmen</button>
                    <a className="linkbtn" href={i.url} target="_blank" rel="noreferrer">Ansehen ↗</a>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <button type="button" className="linkbtn" disabled={busy} onClick={() => setItems(null)}>Nichts davon</button>
        </>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  );
}
