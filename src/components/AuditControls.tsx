"use client";
import { useState } from "react";
import { useSafeTransition } from "@/lib/use-safe-transition";
import { clearHistory, saveAuditSettings, undoActivity } from "@/app/audit-actions";
import { ActionButton, ActionForm } from "./ActionForm";

export function UndoButton({ id, title }: { id: number; title: string }) {
  const [error, setError] = useState("");
  const [pending, start] = useSafeTransition();
  const run = (force: boolean) => start(async () => {
    const r = await undoActivity(id, force);
    if ("warn" in r) { if (window.confirm(`${r.warn}\n\nTrotzdem zurücknehmen?`)) run(true); return; }
    setError("error" in r ? r.error : "");
  });
  return (
    <>
      <button type="button" className="btn small" disabled={pending} onClick={() => { if (window.confirm(`Wirklich rückgängig machen?\n\n${title}`)) run(false); }}>Rückgängig</button>
      {error && <p className="form-error audit-error" role="alert">{error}</p>}
    </>
  );
}

export function AuditSettings({ days }: { days: number }) {
  return (
    <ActionForm action={saveAuditSettings} submitLabel="Speichern">
      <label className="field"><span>Wie lange bleibt der Verlauf erhalten?</span>
        <select name="days" defaultValue={days}><option value={30}>30 Tage</option><option value={90}>90 Tage</option><option value={365}>1 Jahr</option></select>
      </label>
      <p className="hint">Ältere Einträge und dazu aufgehobene Fotos und Dokumente werden endgültig gelöscht.</p>
    </ActionForm>
  );
}

export const ClearHistoryButton = () => (
  <ActionButton className="btn small" confirm="Den ganzen Verlauf löschen? Danach lässt sich nichts davon mehr zurücknehmen." action={() => clearHistory()}>Verlauf leeren</ActionButton>
);
