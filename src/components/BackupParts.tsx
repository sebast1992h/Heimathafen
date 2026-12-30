"use client";
import Link from "next/link";
import { useState } from "react";
import { useSafeTransition } from "@/lib/use-safe-transition";
import { backupNow, restoreBackup, saveBackupSettings } from "@/app/backup-actions";
import { ActionButton, ActionForm } from "./ActionForm";
import { Field } from "./Forms";

export function BackupSettingsForm({ enabled, at, keep }: { enabled: boolean; at: string; keep: number }) {
  return (
    <ActionForm action={saveBackupSettings} submitLabel="Speichern">
      <label className="check"><input type="checkbox" name="enabled" defaultChecked={enabled} /> Jeden Tag automatisch sichern</label>
      <Field label="Uhrzeit"><input type="time" name="at" required defaultValue={at} /></Field>
      <Field label="Wie viele Sicherungen bleiben erhalten?" hint="Ist eine neue Sicherung fertig, werden die ältesten darüber hinaus gelöscht."><input type="number" name="keep" min={1} max={100} defaultValue={keep} /></Field>
      <p className="hint">Der Zielordner (zum Beispiel ein Netzlaufwerk) wird in der Datei <code>.env</code> mit <code>BACKUP_DIR</code> festgelegt. <Link href="/hilfe?t=sicherungsordner">So geht’s</Link></p>
    </ActionForm>
  );
}

export const BackupNowButton = () => <ActionButton action={() => backupNow()} className="btn small">Jetzt sichern</ActionButton>;

export function RestoreButton({ name, label }: { name: string; label: string }) {
  const [state, setState] = useState<"idle" | "busy" | "restarting">("idle");
  const [err, setErr] = useState("");
  const [, start] = useSafeTransition();
  const waitForServer = async () => {
    for (let i = 0; i < 90; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      try { if ((await fetch("/api/health", { cache: "no-store" })).ok && i > 1) { location.href = "/"; return; } } catch {}
    }
    setErr("Die App ist noch nicht wieder da. Bitte die Seite in einer Minute neu laden.");
  };
  if (state === "restarting") return <small className="hint" role="status">Wird zurückgespielt, Heimathafen startet neu …</small>;
  return (
    <>
      <button type="button" className="btn small" disabled={state === "busy"} onClick={() => {
        if (!window.confirm(`Den Stand vom ${label} wiederherstellen?\n\nDer jetzige Stand wird vorher automatisch gesichert. Alle Änderungen seit dieser Sicherung gehen im laufenden Betrieb verloren. Heimathafen startet dabei neu.`)) return;
        setState("busy"); setErr("");
        start(async () => {
          const r = await restoreBackup(name);
          if ("error" in r) { setErr(r.error); setState("idle"); }
          else { setState("restarting"); waitForServer(); }
        });
      }}>{state === "busy" ? "Bitte warten …" : "Wiederherstellen"}</button>
      {err && <small className="form-error" role="alert">{err}</small>}
    </>
  );
}
