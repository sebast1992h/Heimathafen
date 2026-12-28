"use client";
import { useState } from "react";
import { useSafeTransition } from "@/lib/use-safe-transition";
import { archiveExpedition, deleteExpedition, saveExpedition } from "@/app/expedition-actions";
import { saveBacklogItem } from "@/app/actions";
import { ActionButton, ActionForm } from "./ActionForm";
import { Field } from "./Forms";
import { ColorPicker, EmojiPicker } from "./Pickers";
import { EXP } from "@/lib/expedition-core";
import type { Expedition } from "@/db/schema";

export function ExpeditionForm({ exp }: { exp?: Expedition }) {
  return (
    <ActionForm action={saveExpedition} submitLabel={exp ? "Speichern" : `${EXP.one} anlegen`}
      extra={exp && (
        <>
          <ActionButton action={() => archiveExpedition(exp.id, exp.active)} className="btn">{exp.active ? "Archivieren" : "Wieder aktivieren"}</ActionButton>
          <ActionButton action={() => deleteExpedition(exp.id)} className="btn danger" confirm={`„${exp.title}“ löschen? Die Aufgaben bleiben erhalten, gehören dann aber zu keiner ${EXP.one} mehr.`}>Löschen</ActionButton>
        </>
      )}>
      {exp && <input type="hidden" name="id" value={exp.id} />}
      <Field label="Name"><input name="title" required maxLength={80} defaultValue={exp?.title} placeholder="z. B. Kinderzimmer umgestalten" /></Field>
      <Field label="Symbol" as="div"><EmojiPicker name="emoji" defaultValue={exp?.emoji ?? EXP.emoji} /></Field>
      <Field label="Farbe" as="div"><ColorPicker name="colorKey" defaultValue={exp?.colorKey ?? "sky"} /></Field>
      <Field label="Wunschtermin (optional)"><input type="date" name="dueOn" defaultValue={exp?.dueOn ?? ""} /></Field>
      <Field label="Notiz (optional)"><textarea name="note" rows={3} maxLength={600} defaultValue={exp?.note ?? ""} /></Field>
    </ActionForm>
  );
}

export function ProgressBar({ percent, label }: { percent: number; label: string }) {
  return (
    <div className="expbar" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div className="expfill" style={{ width: `${percent}%` }} />
    </div>
  );
}

/** Neue kleine Aufgabe direkt in dieser Expedition (landet im Backlog). */
export function ExpeditionQuickAdd({ expeditionId }: { expeditionId: number }) {
  const [err, setErr] = useState("");
  const [busy, start] = useSafeTransition();
  return (
    <form className="bl-add" onSubmit={(e) => {
      e.preventDefault();
      const form = e.currentTarget, title = String(new FormData(form).get("title") ?? "").trim();
      if (!title) return;
      const f = new FormData();
      f.set("title", title); f.set("emoji", "📝"); f.set("points", "1"); f.set("needsApproval", "on"); f.set("timeOfDay", "day"); f.set("expeditionId", String(expeditionId));
      start(async () => { const r = await saveBacklogItem(f); if ("error" in r) setErr(r.error); else { setErr(""); form.reset(); } });
    }}>
      <input name="title" placeholder="Neue Aufgabe für diese Expedition … (Enter)" aria-label="Neue Aufgabe" autoComplete="off" />
      <button className="btn primary" disabled={busy}>Hinzufügen</button>
      {err && <p className="form-error" role="alert">{err}</p>}
    </form>
  );
}
