import { EmptyState } from "@/components/EmptyState";
import Link from "next/link";
import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { bringLinks, listItems, lists } from "@/db/schema";
import { ActionButton } from "@/components/ActionForm";
import { SwipeRow } from "@/components/Compact";
import { ListForm } from "@/components/Forms";
import { AddItem, ItemRow, SortableItems } from "@/components/ListParts";
import { ListTabs } from "@/components/ListTabs";
import { ModalButton } from "@/components/Modal";
import { clearCheckedItems, syncBringNow } from "@/app/actions";
import { requireCtx } from "@/lib/auth";
import { CATEGORIES, isCategory } from "@/lib/categories";

export default async function ListenPage({ searchParams }: { searchParams: Promise<{ l?: string }> }) {
  const ctx = await requireCtx();
  const q = await searchParams;
  const db = getDb();
  // Versteckte Listen (Geschenke) sehen nur Eltern, Kinder bekommen sie auch nicht über ?l=
  const all = db.select().from(lists).where(and(eq(lists.familyId, ctx.family.id), eq(lists.active, true))).orderBy(lists.id).all()
    .filter((l) => !l.hidden || ctx.canEdit);
  const sel = all.find((l) => l.id === Number(q.l)) ?? all[0];
  const rows = all.length ? db.select().from(listItems).where(and(inArray(listItems.listId, all.map((l) => l.id)), eq(listItems.deleted, false))).orderBy(desc(listItems.id)).all() : [];
  const open = (id: number) => rows.filter((r) => r.listId === id && !r.checked);
  const sortRows = <T extends { id: number; text: string; sortOrder: number }>(a: T[]) =>
    sel?.sortMode === "alpha" ? [...a].sort((x, y) => x.text.localeCompare(y.text, "de", { sensitivity: "base" }))
    : sel?.sortMode === "manual" ? [...a].sort((x, y) => x.sortOrder - y.sortOrder || y.id - x.id)
    : a; // neueste zuerst: rows kommt schon so
  const items = sel ? sortRows(rows.filter((r) => r.listId === sel.id)) : [];
  const manual = sel?.sortMode === "manual";
  const link = sel ? db.select().from(bringLinks).where(eq(bringLinks.listId, sel.id)).get() : undefined;
  const stamp = link?.lastSyncedAt
    ? new Intl.DateTimeFormat("de-DE", { timeZone: ctx.tz, hour: "2-digit", minute: "2-digit" }).format(link.lastSyncedAt)
    : null;
  const done = items.filter((i) => i.checked);

  return (
    <>
      <div className="toolbar">
        <ListTabs on="listen" canEdit={ctx.canEdit} />
        <SwipeRow className="listpills">
        {all.map((l) => (
          <Link key={l.id} href={`?l=${l.id}`} className={`pill${sel?.id === l.id ? " on" : ""}`}>
            {l.emoji} {l.title}{l.hidden && " 🎁"}{open(l.id).length > 0 && <span className="cnt">{open(l.id).length}</span>}
          </Link>
        ))}
        {ctx.canEdit && <ModalButton label="+ Neue Liste" title="Neue Liste" className="pill round"><ListForm /></ModalButton>}
        </SwipeRow>
      </div>
      {!sel ? (
        <EmptyState emoji="🛒" title="Noch keine Liste" help="liste"
          text={ctx.canEdit ? "Eine Einkaufsliste ist der beste Anfang: Jeder schreibt dazu, was fehlt, und der Essensplan füllt sie mit." : "Hier schreibt ihr auf, was fehlt. Ein Elternteil kann eine Liste anlegen."}>
          {ctx.canEdit && <>
            <ModalButton label="🛒 Einkaufsliste anlegen" title="Neue Liste" className="btn primary small"><ListForm title="Einkauf" /></ModalButton>
            <Link className="btn small" href="/verwaltung?tab=verbindungen">Mit Bring! verbinden</Link>
          </>}
        </EmptyState>
      ) : (
        <div className="scroll listpane">
          <div className="listhead">
            <h2>{sel.emoji} {sel.title}{sel.hidden && <span className="hiddenchip" title="Nur Eltern sehen diese Liste"> 🎁 versteckt</span>}</h2>
            {link && (
              <span className={`bringchip${link.lastError ? " err" : ""}`} title={link.lastError ?? undefined}>
                {link.lastError ? "Bring! Fehler" : `Bring! · Stand ${stamp ?? "–"} Uhr`}
              </span>
            )}
            <div className="grow" />
            {link && <ActionButton action={syncBringNow.bind(null, link.id)} className="btn small" keepOpen>Abgleichen</ActionButton>}
            {ctx.canEdit && <ModalButton label="✎" title="Liste bearbeiten" className="iconbtn"><ListForm list={sel} /></ModalButton>}
          </div>
          {link?.lastError && <p className="form-error">{link.lastError}</p>}
          <AddItem listId={sel.id} />
          {items.length === 0 && <p className="hint" style={{ padding: "1rem 0" }}>Die Liste ist leer. Schreib oben hinein, was fehlt.</p>}
          {sel.grouped ? (
            CATEGORIES.map((c) => {
              const rows = items.filter((i) => !i.checked && (isCategory(i.category) ? i.category : "sonstiges") === c.key);
              if (!rows.length) return null;
              return (
                <div key={c.key}>
                  <div className="catname">{c.emoji} {c.label} <span className="hint">{rows.length}</span></div>
                  <SortableItems listId={sel.id} grouped manual={manual} items={rows.map((i) => ({ id: i.id, text: i.text, spec: i.spec, category: isCategory(i.category) ? i.category : "sonstiges" }))} />
                </div>
              );
            })
          ) : (
            <SortableItems listId={sel.id} grouped={false} manual={manual} items={items.filter((i) => !i.checked).map((i) => ({ id: i.id, text: i.text, spec: i.spec, category: null }))} />
          )}
          {done.length > 0 && (
            <>
              <div className="sect" style={{ margin: "1rem 0 .4rem" }}>Erledigt ({done.length})</div>
              <div className="items">{done.map((i) => <ItemRow key={i.id} id={i.id} text={i.text} spec={i.spec} checked category={i.category} grouped={sel.grouped} />)}</div>
              <div style={{ margin: ".8rem 0 5rem" }}>
                <ActionButton action={clearCheckedItems.bind(null, sel.id)} className="btn small" keepOpen>Erledigte entfernen</ActionButton>
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
}
