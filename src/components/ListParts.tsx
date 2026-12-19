"use client";
import { useRef, useState, useTransition } from "react";
import { ActionButton, ActionForm } from "./ActionForm";
import { ModalShell } from "./Modal";
import { addListItem, deleteListItem, toggleListItem, updateListItem } from "@/app/actions";
import { CATEGORIES } from "@/lib/categories";

export function AddItem({ listId }: { listId: number }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  return (
    <form
      className="additem"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const fd = new FormData(form);
        start(async () => {
          const r = await addListItem(listId, fd);
          if ("error" in r) setErr(r.error);
          else {
            setErr("");
            form.reset();
            ref.current?.focus();
          }
        });
      }}
    >
      <input ref={ref} name="text" placeholder="Was fehlt?" autoComplete="off" required maxLength={80} aria-label="Eintrag" />
      <input name="spec" placeholder="Menge" autoComplete="off" maxLength={40} aria-label="Menge" className="qty" />
      <button className="btn primary" disabled={pending}>Hinzufügen</button>
      {err && <span className="form-error" role="alert">{err}</span>}
    </form>
  );
}

function ItemEditForm({ id, text, spec, category, showCategory }: { id: number; text: string; spec: string; category: string | null; showCategory: boolean }) {
  return (
    <ActionForm
      action={(fd) => updateListItem(id, fd)}
      submitLabel="Speichern"
      extra={<ActionButton action={() => deleteListItem(id)} className="btn danger">Entfernen</ActionButton>}
    >
      <label className="field"><span className="lbl">Name</span><input name="text" required maxLength={80} defaultValue={text} autoComplete="off" /></label>
      <label className="field"><span className="lbl">Menge</span><input name="spec" maxLength={40} defaultValue={spec} autoComplete="off" /></label>
      <label className="field">
        <span className="lbl">Kategorie</span>
        <select name="category" defaultValue={category ?? "sonstiges"}>
          {CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.emoji} {c.label}</option>)}
        </select>
        <small className="hint">{showCategory ? "Heimathafen merkt sich die Kategorie für diesen Artikel." : "Die Liste ist nicht nach Kategorien gruppiert, die Kategorie wird trotzdem gemerkt."}</small>
      </label>
    </ActionForm>
  );
}

export function ItemRow({
  id, text, spec, checked, category, grouped,
}: { id: number; text: string; spec: string; checked: boolean; category: string | null; grouped: boolean }) {
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className={`item${checked ? " done" : ""}${pending ? " busy" : ""}`}>
        <button type="button" className="ichk" aria-pressed={checked} aria-label={checked ? "Wieder öffnen" : "Abhaken"} onClick={() => start(async () => { await toggleListItem(id); })}>
          <svg viewBox="0 0 24 24" strokeWidth="3.2"><path d="m6 12.5 4 4 8-9" /></svg>
        </button>
        <span className="itxt" role="button" tabIndex={0} aria-label={`${text} bearbeiten`} onClick={() => setOpen(true)} onKeyDown={(e) => e.key === "Enter" && setOpen(true)}>
          <b>{text}</b>{spec && <small>{spec}</small>}
        </span>
        <button type="button" className="idel" aria-label={`${text} entfernen`} onClick={() => start(async () => { await deleteListItem(id); })}>✕</button>
      </div>
      {open && (
        <ModalShell title="Eintrag bearbeiten" onClose={() => setOpen(false)}>
          <ItemEditForm id={id} text={text} spec={spec} category={category} showCategory={grouped} />
        </ModalShell>
      )}
    </>
  );
}
