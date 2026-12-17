"use client";
import { useRef, useState, useTransition } from "react";
import { addListItem, deleteListItem, toggleListItem } from "@/app/actions";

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

export function ItemRow({ id, text, spec, checked }: { id: number; text: string; spec: string; checked: boolean }) {
  const [pending, start] = useTransition();
  return (
    <div className={`item${checked ? " done" : ""}${pending ? " busy" : ""}`}>
      <button type="button" className="ichk" aria-pressed={checked} aria-label={checked ? "Wieder öffnen" : "Abhaken"} onClick={() => start(async () => { await toggleListItem(id); })}>
        <svg viewBox="0 0 24 24" strokeWidth="3.2"><path d="m6 12.5 4 4 8-9" /></svg>
      </button>
      <span className="itxt"><b>{text}</b>{spec && <small>{spec}</small>}</span>
      <button type="button" className="idel" aria-label={`${text} entfernen`} onClick={() => start(async () => { await deleteListItem(id); })}>✕</button>
    </div>
  );
}
