import { ActionButton } from "./ActionForm";
import { MealieForm } from "./MealieForm";
import { ModalButton } from "./Modal";
import { disconnectMealie } from "@/app/meal-actions";
import type { Ctx } from "@/lib/auth";
import { mealieConfig, mealieVersion } from "@/lib/mealie";

export function MealieSection({ ctx }: { ctx: Ctx }) {
  const cfg = mealieConfig();
  const admin = ctx.user.role === "admin" && ctx.canEdit;
  return (
    <>
      <h2 className="h3" id="mealie">Mealie</h2>
      <div className="list">
        <div className="row-item">
          {cfg ? <span>Verbunden mit {cfg.url}{mealieVersion() ? ` (Mealie ${mealieVersion()})` : ""}</span> : <span>Nicht verbunden</span>}
          <small className="hint">{cfg ? "Rezepte, Bilder und Zutaten kommen aus Mealie. Geplant wird in Heimathafen." : "Rezepte aus Mealie im Essensplan nutzen."}</small>
          {admin && (
            <span className="rowbtns">
              <ModalButton label={cfg ? "Ändern" : "Mit Mealie verbinden"} title="Mealie" className={`btn small${cfg ? "" : " primary"}`}>
                <MealieForm url={cfg?.url} group={cfg?.group} hasToken={!!cfg} />
              </ModalButton>
              {cfg && <ActionButton action={disconnectMealie} className="btn danger small" confirm="Mealie trennen? Gespeicherte Rezepte bleiben erhalten.">Trennen</ActionButton>}
            </span>
          )}
        </div>
      </div>
    </>
  );
}
