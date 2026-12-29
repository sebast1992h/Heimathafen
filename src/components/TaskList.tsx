"use client";
import { useState, type ReactNode } from "react";
import { deleteChoreCategory, saveChoreCategory } from "@/app/actions";
import type { Person } from "@/lib/types";
import { ActionButton, ActionForm } from "./ActionForm";
import { ChoreForm } from "./ChoreForm";
import { Field } from "./Forms";
import { ModalButton } from "./Modal";
import type { CatOpt } from "./PetsContext";
import { EmojiPicker } from "./Pickers";

type Row = { id: number; categoryId: number | null; node: ReactNode };

/** Alle Aufgaben in der Verwaltung, mit Filterknöpfen je Kategorie. */
export function TaskList({ categories, rows, canEdit, people, today }: { categories: CatOpt[]; rows: Row[]; canEdit: boolean; people: Person[]; today: string }) {
  const [picked, setPicked] = useState<number | "all" | "none">("all");
  const loose = rows.filter((r) => r.categoryId === null).length;
  const current = categories.find((c) => c.id === picked);
  // gelöschte oder leer gewordene Auswahl fällt auf „Alle“ zurück
  const filter = picked === "all" || current || (picked === "none" && loose) ? picked : "all";
  const shown = rows.filter((r) => filter === "all" || r.categoryId === (filter === "none" ? null : filter));
  const chip = (key: number | "all" | "none", label: string, n: number) => (
    <button type="button" key={key} className={`opt${filter === key ? " on" : ""}`} aria-pressed={filter === key} onClick={() => setPicked(key)}>{label} <small>{n}</small></button>
  );
  return (
    <>
      <div className="chips catbar" role="group" aria-label="Kategorien">
        {chip("all", "Alle", rows.length)}
        {categories.map((c) => chip(c.id, `${c.emoji} ${c.name}`.trim(), rows.filter((r) => r.categoryId === c.id).length))}
        {loose > 0 && chip("none", "Ohne", loose)}
        {canEdit && <ModalButton label="+ Kategorie" title="Neue Kategorie" className="opt"><CategoryForm /></ModalButton>}
      </div>
      <div className="list">
        {shown.length === 0 && <p className="hint">{filter === "all" ? "Noch keine Aufgaben." : "Keine Aufgaben in dieser Kategorie."}</p>}
        {shown.map((r) => <div key={r.id}>{r.node}</div>)}
        {canEdit && (
          <div className="rowbtns">
            <ModalButton label="+ Aufgabe hinzufügen" title="Neue Aufgabe" className="btn primary small"><ChoreForm people={people} today={today} defaultCategory={current?.id} /></ModalButton>
            {current && <ModalButton key={current.id} label="Kategorie ändern" title={current.name} className="btn small"><CategoryForm category={current} /></ModalButton>}
          </div>
        )}
      </div>
    </>
  );
}

function CategoryForm({ category }: { category?: CatOpt }) {
  return (
    <ActionForm
      action={saveChoreCategory}
      submitLabel={category ? "Speichern" : "Anlegen"}
      extra={category && <ActionButton action={() => deleteChoreCategory(category.id)} className="btn danger" confirm={`Kategorie „${category.name}“ löschen? Die Aufgaben bleiben erhalten.`}>Löschen</ActionButton>}
    >
      {category && <input type="hidden" name="id" value={category.id} />}
      <Field label="Name"><input name="name" required maxLength={30} defaultValue={category?.name} /></Field>
      <Field label="Symbol" as="div"><EmojiPicker name="emoji" allowNone defaultValue={category?.emoji ?? ""} first={["🏠", "🎒", "🐾", "🌳", "🍽️", "🧺"]} /></Field>
    </ActionForm>
  );
}
