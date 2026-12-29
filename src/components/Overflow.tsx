"use client";
import { useState, type CSSProperties } from "react";
import { EventItem } from "./EventItem";
import { ModalShell } from "./Modal";
import { personsOf, type CalItem } from "@/lib/cal";
import type { Person } from "@/lib/types";

/** "+N": die Einträge, die in der Ansicht keinen Platz mehr haben, in einer Liste. */
export function Overflow({
  items, day, people, canEdit, today, title, style, className = "plusn",
}: { items: CalItem[]; day: string; people: Person[]; canEdit: boolean; today: string; title: string; style?: CSSProperties; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} style={style} onClick={() => setOpen(true)} aria-label={`${items.length} weitere Einträge anzeigen`}>+{items.length}</button>
      {open && (
        <ModalShell title={title} onClose={() => setOpen(false)}>
          <div className="ovlist">
            {items.map((e) => (
              <EventItem key={e.key} item={e} day={day} persons={personsOf(e, people)} people={people} canEdit={canEdit} today={today} variant="chip"
                time={e.allDay ? undefined : `${e.startTime} – ${e.endTime}`} />
            ))}
          </div>
        </ModalShell>
      )}
    </>
  );
}
