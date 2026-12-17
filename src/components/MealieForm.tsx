"use client";
import { ActionForm } from "./ActionForm";
import { saveMealieSettings } from "@/app/meal-actions";

export function MealieForm({ url, group, hasToken }: { url?: string; group?: string; hasToken: boolean }) {
  return (
    <ActionForm action={saveMealieSettings} submitLabel="Prüfen und speichern">
      <p className="lead">
        Gib Mealie mit IP-Adresse und Port an, zum Beispiel <code>192.168.1.20:9925</code>. Läuft Mealie auf demselben Rechner wie Heimathafen, nimm die
        Netzwerk-Adresse des Rechners. <code>localhost</code> funktioniert innerhalb des Containers nicht.
      </p>
      <label className="field"><span className="lbl">Adresse von Mealie</span><input name="url" required defaultValue={url} placeholder="192.168.1.20:9925" autoComplete="off" /></label>
      <label className="field">
        <span className="lbl">API-Token</span>
        <input type="password" name="token" required={!hasToken} autoComplete="off" placeholder={hasToken ? "Leer lassen, um den gespeicherten Token zu behalten" : ""} />
        <small className="hint">In Mealie: Profilbild, Einstellungen, API-Tokens, neuen Token erstellen.</small>
      </label>
      <details className="howto">
        <summary>Erweitert</summary>
        <label className="field" style={{ marginTop: ".6rem" }}>
          <span className="lbl">Gruppe (für den Link „In Mealie öffnen“)</span>
          <input name="group" defaultValue={group ?? "home"} autoComplete="off" />
        </label>
      </details>
    </ActionForm>
  );
}
