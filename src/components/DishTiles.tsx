"use client";
import { Sym } from "./Sym";
import { Thumb } from "./MealDialog";
import { dishSymbol } from "@/lib/symbols";
import type { RecipeInfo } from "@/lib/types";

/** "Was gibt's?": die häufigsten Gerichte zum Antippen, dazu Reste. */
export function DishTiles({ dishes, busy, onDish, onRest }: { dishes: RecipeInfo[]; busy: boolean; onDish: (id: number) => void; onRest: () => void }) {
  return (
    <div className="tiles dishes">
      {dishes.map((d) => (
        <button type="button" key={d.id} className="tile" disabled={busy} onClick={() => onDish(d.id)}>
          {d.imageName ? <Thumb imageName={d.imageName} emoji={null} size="md" /> : <Sym s={dishSymbol(d.title, d.emoji)} />}
          <span>{d.title}</span>
        </button>
      ))}
      <button type="button" className="tile" disabled={busy} onClick={onRest}><Sym s="♻️" /><span>Reste</span></button>
    </div>
  );
}
