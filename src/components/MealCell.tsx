"use client";
import { useState } from "react";
import { CopyDialog } from "./CopyDialog";
import { MealDialog, Thumb } from "./MealDialog";
import { MealMenu, type Dish } from "./MealMenu";
import { ModalShell } from "./Modal";
import type { SuggestSetup } from "./MealSuggest";
import { colorVars } from "@/lib/colors";
import { MAIN_COURSE } from "@/lib/courses";
import type { ListOpt, RecipeInfo } from "@/lib/types";

type Common = { canEdit: boolean; isDisplay: boolean; lists: ListOpt[]; defaultListId: number | null; tiles: RecipeInfo[]; symbols: Record<string, string>; suggest?: SuggestSetup | null };

export function MealCell({
  date, slot, color, heading, dishes, ...c
}: { date: string; slot: string; color: string; heading: string; dishes: Dish[] } & Common) {
  const [open, setOpen] = useState(false);
  const clickable = c.canEdit || dishes.length > 0;
  const one = dishes.length === 1 ? dishes[0] : null;
  const main = dishes.find((d) => d.course === MAIN_COURSE);
  const thumb = (d: Dish) => <Thumb imageName={d.recipe?.imageName ?? null} emoji={d.leftover ? "♻️" : d.recipe?.emoji ?? d.emoji} size="lg" />;
  const label = dishes.length ? `${dishes.map((d) => (one && d === main ? d.title : `${d.course}: ${d.title}`)).join(", ")}, ${heading}` : `${heading}: nichts geplant`;
  return (
    <>
      <button type="button" className={`meal${dishes.length ? "" : " empty"}`} style={colorVars(color)} disabled={!clickable} onClick={() => setOpen(true)} aria-label={label}>
        {one ? (
          <>
            <span className="mimg">{thumb(one)}</span>
            {one.course !== MAIN_COURSE && <span className="mcourse">{one.course}</span>}
            <span className="mtitle">{one.title}</span>
          </>
        ) : dishes.length ? (
          <span className="mcourses">
            {dishes.map((d) => (
              <span key={d.id} className={`mline${d === main ? " main" : ""}`}>
                <span className="mcourse">{d.course}</span>
                <span className="mname">{d.title}</span>
              </span>
            ))}
          </span>
        ) : (
          c.canEdit && <span className="madd">+</span>
        )}
      </button>
      {open && (
        <ModalShell title={heading} onClose={() => setOpen(false)}>
          <MealMenu date={date} slot={slot} dishes={dishes} {...c} />
        </ModalShell>
      )}
    </>
  );
}

/** Tageskopf im Essensplan: Tippen öffnet "Tag kopieren". */
export function DayHead({ date, label, num, today, canEdit, counts }: {
  date: string; label: string; num: number; today: boolean; canEdit: boolean; counts: Record<string, number>;
}) {
  const [open, setOpen] = useState(false);
  const inner = <>{label},<span className="dn">{num}</span></>;
  if (!canEdit) return <div className={`dh${today ? " today" : ""}`}>{inner}</div>;
  return (
    <>
      <button type="button" className={`dh pick${today ? " today" : ""}`} onClick={() => setOpen(true)} aria-label={`${label} ${num}: Tag kopieren`}>{inner}</button>
      {open && (
        <ModalShell title="Tag kopieren" onClose={() => setOpen(false)}>
          <CopyDialog mode="day" fromDate={date} counts={counts} />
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
        <b>{recipe.title}{c.canEdit && !c.isDisplay && recipe.rating !== 0 && <span aria-label={recipe.rating > 0 ? "Daumen hoch" : "Daumen runter"}> {recipe.rating > 0 ? "👍" : "👎"}</span>}</b>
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
