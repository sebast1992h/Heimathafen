"use client";
import { useState } from "react";
import { MealDialog, Thumb } from "./MealDialog";
import { ModalShell } from "./Modal";
import { colorVars } from "@/lib/colors";
import type { ListOpt, RecipeInfo } from "@/lib/types";

type Meal = { id: number; title: string; emoji: string | null; leftover: boolean };
type Common = { canEdit: boolean; lists: ListOpt[]; defaultListId: number | null };

export function MealCell({
  date, slot, color, heading, meal, recipe, ...c
}: { date: string; slot: string; color: string; heading: string; meal: Meal | null; recipe: RecipeInfo | null } & Common) {
  const [open, setOpen] = useState(false);
  const clickable = c.canEdit || !!meal;
  return (
    <>
      <button type="button" className={`meal${meal ? "" : " empty"}`} style={colorVars(color)} disabled={!clickable} onClick={() => setOpen(true)} aria-label={meal ? `${meal.title}, ${heading}` : `${heading}: nichts geplant`}>
        {meal ? (
          <>
            <span className="mimg"><Thumb imageName={recipe?.imageName ?? null} emoji={meal.leftover ? "♻️" : recipe?.emoji ?? meal.emoji} size="lg" /></span>
            <span className="mtitle">{meal.title}</span>
          </>
        ) : (
          c.canEdit && <span className="madd">+</span>
        )}
      </button>
      {open && (
        <ModalShell title={heading} onClose={() => setOpen(false)}>
          <MealDialog mode="meal" date={date} slot={slot} meal={meal} recipe={recipe} {...c} />
        </ModalShell>
      )}
    </>
  );
}

export function RecipeCard({ recipe, ...c }: { recipe: RecipeInfo } & Common) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="rcard" onClick={() => setOpen(true)}>
        <span className="rimg"><Thumb imageName={recipe.imageName} emoji={recipe.emoji} size="lg" /></span>
        <b>{recipe.title}</b>
        <small>{recipe.source === "mealie" ? "Mealie" : recipe.source === "web" ? "Webseite" : "Eigenes"}</small>
      </button>
      {open && (
        <ModalShell title={recipe.title} onClose={() => setOpen(false)}>
          <MealDialog mode="recipe" recipe={recipe} {...c} />
        </ModalShell>
      )}
    </>
  );
}
