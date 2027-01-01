"use client";
import { useState } from "react";
import { CopyDialog } from "./CopyDialog";
import { MealDialog, Thumb } from "./MealDialog";
import { ModalButton } from "./Modal";
import type { SuggestSetup } from "./MealSuggest";
import { MAIN_COURSE } from "@/lib/courses";
import type { ListOpt, RecipeInfo } from "@/lib/types";

export type Dish = { id: number; title: string; emoji: string | null; leftover: boolean; course: string; recipe: RecipeInfo | null };

/** Dialog einer Mahlzeit: bei einem Gericht direkt dessen Ansicht, bei mehreren die Übersicht der Gänge. */
export function MealMenu({ date, slot, dishes, ...c }: { date: string; slot: string; dishes: Dish[]; canEdit: boolean; isDisplay: boolean; lists: ListOpt[]; defaultListId: number | null; tiles: RecipeInfo[]; symbols: Record<string, string>; suggest?: SuggestSetup | null }) {
  const [at, setAt] = useState<number | "add" | null>(null); // null = Übersicht
  // Beim ersten Gericht bleibt der Dialog auf seiner Abschlussmeldung, auch wenn die Seite neu lädt.
  const [fresh, setFresh] = useState(dishes.length === 0);
  const [round, setRound] = useState(0); // jeder weitere Gang beginnt von vorn
  const addCourse = () => { setFresh(false); setRound((n) => n + 1); setAt("add"); };

  if (fresh) return <MealDialog mode="meal" date={date} slot={slot} onAddCourse={addCourse} {...c} />;
  if (at === "add") {
    return <MealDialog key={`add${round}`} onAddCourse={addCourse} mode="meal" date={date} slot={slot} course={dishes.some((d) => d.course === MAIN_COURSE) ? "Beilage" : MAIN_COURSE} onBack={() => setAt(null)} {...c} />;
  }
  const single = dishes.length === 1;
  const sel = single ? dishes[0] : dishes.find((d) => d.id === at);
  if (sel) {
    return (
      <MealDialog
        key={sel.id} mode="meal" date={date} slot={slot} meal={sel} recipe={sel.recipe}
        onAddCourse={c.canEdit ? addCourse : undefined} onBack={single ? undefined : () => setAt(null)} {...c}
      />
    );
  }
  return (
    <div>
      <div className="menulist">
        {dishes.map((d) => (
          <div key={d.id} className="dishrow">
            <button type="button" className="pickrow" onClick={() => setAt(d.id)}>
              <Thumb imageName={d.recipe?.imageName ?? null} emoji={d.leftover ? "♻️" : d.recipe?.emoji ?? d.emoji} size="sm" />
              <span className="pt"><b>{d.title}</b><small>{d.course}</small></span>
            </button>
            {d.recipe?.sourceUrl && !c.isDisplay && (
              <a className="btn small" href={d.recipe.sourceUrl} target="_blank" rel="noreferrer" aria-label={`Rezept öffnen: ${d.title}`}>Rezept ↗</a>
            )}
          </div>
        ))}
      </div>
      {c.canEdit && dishes.length > 0 && (
        <div className="actions" style={{ justifyContent: "flex-start" }}>
          <button type="button" className="btn primary" onClick={() => setAt("add")}>+ Gang hinzufügen</button>
          <ModalButton label="Kopieren …" title="Essen kopieren" className="btn"><CopyDialog mode="meal" fromDate={date} fromSlot={slot} /></ModalButton>
        </div>
      )}
    </div>
  );
}
