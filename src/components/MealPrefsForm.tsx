"use client";
import { ActionForm } from "./ActionForm";
import { saveMealPrefs } from "@/app/suggest-actions";
import { DIETS, type Prefs } from "@/lib/meal-suggest";

export function MealPrefsForm({ prefs }: { prefs: Prefs }) {
  return (
    <ActionForm action={saveMealPrefs} submitLabel="Speichern">
      <label className="field">
        <span className="lbl">Ernährungsform</span>
        <select name="diet" defaultValue={prefs.diet}>{Object.entries(DIETS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      </label>
      <label className="field"><span className="lbl">Unverträglichkeiten und Allergien</span><input name="allergies" defaultValue={prefs.allergies} maxLength={200} placeholder="z. B. Laktose, Erdnüsse" /></label>
      <label className="field"><span className="lbl">Mögen wir nicht</span><input name="dislikes" defaultValue={prefs.dislikes} maxLength={200} placeholder="z. B. Pilze, Rosenkohl" /></label>
      <label className="field"><span className="lbl">Feste Regeln</span><textarea name="rules" rows={3} defaultValue={prefs.rules} maxLength={400} placeholder="z. B. Freitags Fisch, sonntags darf es aufwendiger sein" /></label>
      <label className="field"><span className="lbl">Personen beim Essen</span><input name="persons" type="number" min={1} max={20} defaultValue={prefs.persons || ""} placeholder="4" /></label>
    </ActionForm>
  );
}
