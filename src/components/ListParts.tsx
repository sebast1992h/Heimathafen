"use client";
import { useEffect, useRef, useState } from "react";
import { useSafeTransition } from "@/lib/use-safe-transition";
import { ActionButton, ActionForm } from "./ActionForm";
import { ModalShell } from "./Modal";
import { addListItem, deleteListItem, reorderListItems, toggleListItem, updateListItem } from "@/app/actions";
import { moveBefore } from "@/lib/backlog";
import { CATEGORIES } from "@/lib/categories";

export function AddItem({ listId }: { listId: number }) {
  const [pending, start] = useSafeTransition();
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
      <button className="btn primary addbtn" disabled={pending} aria-label="Hinzufügen"><span className="lg">Hinzufügen</span><span className="sm" aria-hidden>+</span></button>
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
  const [pending, start] = useSafeTransition();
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

export type SortItem = { id: number; text: string; spec: string; category: string | null };

/** Offene Einträge; bei eigener Reihenfolge lassen sie sich am Griff ⠿ ziehen (Maus und Touch). */
export function SortableItems({ listId, items, grouped, manual }: { listId: number; items: SortItem[]; grouped: boolean; manual: boolean }) {
  const [local, setLocal] = useState<number[] | null>(null);
  const [drag, setDrag] = useState<{ x: number; y: number; label: string } | null>(null);
  const [hover, setHover] = useState<{ id: number; after: boolean } | null>(null);
  const hoverRef = useRef(hover);
  const [err, setErr] = useState("");
  const [, start] = useSafeTransition();
  useEffect(() => setLocal(null), [items]);
  const ordered = local ? [...items].sort((a, b) => local.indexOf(a.id) - local.indexOf(b.id)) : items;

  const startDrag = (e: React.PointerEvent, it: SortItem) => {
    if (e.button > 0) return;
    e.preventDefault();
    const upd = (h: typeof hover) => { hoverRef.current = h; setHover(h); };
    const move = (ev: PointerEvent) => {
      setDrag({ x: ev.clientX, y: ev.clientY, label: it.text });
      const el = (document.elementFromPoint(ev.clientX, ev.clientY)?.closest("[data-item]") ?? null) as HTMLElement | null;
      if (!el || el.dataset.group !== String(listId) + ":" + (it.category ?? "")) return upd(null);
      const r = el.getBoundingClientRect();
      upd({ id: Number(el.dataset.item), after: ev.clientY > r.top + r.height / 2 });
    };
    const end = (cancelled: boolean) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      const h = hoverRef.current;
      upd(null);
      setDrag(null);
      if (cancelled || !h || h.id === it.id) return;
      const order = moveBefore(ordered.map((x) => x.id), it.id, h.id, h.after);
      setLocal(order);
      start(async () => {
        const r = await reorderListItems(listId, order);
        if ("error" in r) { setErr(r.error); setLocal(null); } else setErr("");
      });
    };
    const up = () => end(false);
    const cancel = () => end(true);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    setDrag({ x: e.clientX, y: e.clientY, label: it.text });
  };

  return (
    <div className="items">
      {err && <p className="form-error" role="alert">{err}</p>}
      {ordered.map((i) => (
        <div
          key={i.id} className={`irow${drag && hover?.id === i.id ? (hover.after ? " drop-after" : " drop-before") : ""}`}
          data-item={i.id} data-group={`${listId}:${i.category ?? ""}`}
        >
          {manual && <span className="grip" title="Ziehen, um die Reihenfolge zu ändern" aria-label={`${i.text} ziehen`} onPointerDown={(e) => startDrag(e, i)}>⠿</span>}
          <ItemRow id={i.id} text={i.text} spec={i.spec} checked={false} category={i.category} grouped={grouped} />
        </div>
      ))}
      {drag && <div className="bl-ghost" style={{ left: drag.x + 12, top: drag.y + 12 }}>{drag.label}</div>}
    </div>
  );
}
