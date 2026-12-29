"use client";
import { ActionForm } from "./ActionForm";
import { saveImmichSettings } from "@/app/immich-actions";
import { NEEDED } from "@/lib/immich-core";

export function ImmichForm({ url, hasKey }: { url?: string; hasKey: boolean }) {
  return (
    <ActionForm action={saveImmichSettings} submitLabel="Prüfen und speichern">
      <p className="lead">
        Gib Immich mit IP-Adresse und Port an, zum Beispiel <code>192.168.1.20:2283</code>. Läuft Immich auf demselben Rechner wie Heimathafen, nimm die
        Netzwerk-Adresse des Rechners. <code>localhost</code> funktioniert innerhalb des Containers nicht.
      </p>
      <label className="field"><span className="lbl">Adresse von Immich</span><input name="url" required defaultValue={url} placeholder="192.168.1.20:2283" autoComplete="off" /></label>
      <label className="field">
        <span className="lbl">API-Schlüssel</span>
        <input type="password" name="key" required={!hasKey} autoComplete="off" placeholder={hasKey ? "Leer lassen, um den gespeicherten Schlüssel zu behalten" : ""} />
      </label>
      <div className="howto">
        <b>So bekommst du den Schlüssel</b>
        <ol>
          <li>In Immich im Browser auf dein Profilbild tippen, dann Kontoeinstellungen, API-Schlüssel, neuer Schlüssel.</li>
          <li>Nur diese vier Rechte anhaken: {NEEDED.map((n, i) => <span key={n}>{i ? ", " : ""}<code>{n}</code></span>)}. Damit kann Heimathafen Fotos ansehen, aber nichts ändern oder löschen.</li>
          <li>Schlüssel kopieren und hier einfügen.</li>
        </ol>
      </div>
    </ActionForm>
  );
}
