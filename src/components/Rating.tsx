"use client";
import { useState } from "react";
import { rateRecipe } from "@/app/suggest-actions";
import { useSafeTransition } from "@/lib/use-safe-transition";

/** Daumen hoch oder runter; nochmal tippen nimmt die Bewertung zurück. */
export function Rating({ recipeId, rating }: { recipeId: number; rating: number }) {
  const [value, setValue] = useState(rating);
  const [error, setError] = useState("");
  const [busy, start] = useSafeTransition();
  const rate = (v: number) => {
    const next = value === v ? 0 : v;
    setError("");
    start(async () => {
      const r = await rateRecipe(recipeId, next);
      if ("error" in r) setError(r.error);
      else setValue(next);
    });
  };
  return (
    <div className="rating" role="group" aria-label="Wie kam das Gericht an?">
      <button type="button" aria-pressed={value === 1} aria-label="Daumen hoch" disabled={busy} onClick={() => rate(1)}>👍</button>
      <button type="button" aria-pressed={value === -1} aria-label="Daumen runter" disabled={busy} onClick={() => rate(-1)}>👎</button>
      <small className="hint">{value === 1 ? "Kommt gut an" : value === -1 ? "Nicht mehr vorschlagen" : "Wie kam es an?"}</small>
      {error && <small className="form-error" role="alert">{error}</small>}
    </div>
  );
}
