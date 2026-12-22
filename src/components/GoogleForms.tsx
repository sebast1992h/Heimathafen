"use client";
import { useState } from "react";
import { ActionForm } from "./ActionForm";
import { saveGoogleCredentials, saveGoogleSources, setWriteTarget } from "@/app/actions";
import type { Person } from "@/lib/types";

export function GoogleCredsForm() {
  return (
    <ActionForm action={saveGoogleCredentials} submitLabel="Speichern">
      <label className="field"><span className="lbl">Client-ID</span><input name="clientId" required autoComplete="off" placeholder="1234-abc.apps.googleusercontent.com" /></label>
      <label className="field"><span className="lbl">Client-Secret</span><input type="password" name="clientSecret" required autoComplete="off" /></label>
    </ActionForm>
  );
}

export type SourceView = { id: number; name: string; enabled: boolean; mode: "family" | "person"; kind: "regular" | "birthday"; ownerUserId: number | null; lastError: string | null };

function SourceRow({ s, people }: { s: SourceView; people: Person[] }) {
  const [on, setOn] = useState(s.enabled);
  const [mode, setMode] = useState(s.mode);
  const [kind, setKind] = useState(s.kind);
  return (
    <div className="srcrow">
      <label className="check"><input type="checkbox" name="enabled" value={s.id} checked={on} onChange={(e) => setOn(e.target.checked)} /> {s.name}</label>
      {on && (
        <div className="srcopts">
          <select name={`kind_${s.id}`} value={kind} onChange={(e) => setKind(e.target.value as "regular" | "birthday")} aria-label="Art der Termine">
            <option value="regular">Normaler Kalender</option>
            <option value="birthday">Geburtstagskalender</option>
          </select>
          {kind === "regular" && (
            <>
              <select name={`mode_${s.id}`} value={mode} onChange={(e) => setMode(e.target.value as "family" | "person")} aria-label="Art des Kalenders">
                <option value="family">Familienkalender: Name steht vor dem Titel</option>
                <option value="person">Persönlicher Kalender von …</option>
              </select>
              {mode === "person" && (
                <select name={`owner_${s.id}`} defaultValue={s.ownerUserId ?? ""} aria-label="Wem gehört der Kalender?">
                  {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              )}
            </>
          )}
        </div>
      )}
      {s.lastError && <small className="form-error">{s.lastError}</small>}
    </div>
  );
}

export function GoogleSourcesForm({ accountId, sources, people }: { accountId: number; sources: SourceView[]; people: Person[] }) {
  return (
    <ActionForm action={(fd) => saveGoogleSources(accountId, fd)} submitLabel="Speichern und abgleichen">
      <p className="lead">
        Bei einem <b>Familienkalender</b> erkennt Heimathafen Namen vor dem Titel, zum Beispiel „Papa: Einkaufen gehen“. Termine ohne Namen gelten für alle.
        Bei einem <b>persönlichen Kalender</b> gehören alle Termine einer Person.
        Markiere einen Kalender als <b>Geburtstagskalender</b>, damit dessen Ganztagstermine im Header angezeigt werden.
      </p>
      {sources.length === 0 && <p className="hint">Keine Kalender gefunden.</p>}
      {sources.map((s) => <SourceRow key={s.id} s={s} people={people} />)}
    </ActionForm>
  );
}

export function WriteTargetForm({ targets, current }: { targets: { value: string; label: string }[]; current: string }) {
  return (
    <ActionForm action={setWriteTarget} submitLabel="Speichern">
      <label className="field">
        <span className="lbl">Neue Termine standardmäßig speichern in</span>
        <select name="target" defaultValue={current}>
          {targets.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
        <small className="hint">Im Terminformular kannst du das pro Termin ändern. Namen werden als „Papa: Titel“ in den Titel geschrieben, wenn der Google-Kalender ein Familienkalender ist.</small>
      </label>
    </ActionForm>
  );
}
