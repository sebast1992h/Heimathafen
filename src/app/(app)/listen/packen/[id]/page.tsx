import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { listItems } from "@/db/schema";
import { ModalButton } from "@/components/Modal";
import { TripForm } from "@/components/TripForm";
import { BagManager, TripView, type OwnerView } from "@/components/TripParts";
import { TripWeather } from "@/components/TripWeather";
import { requireCtx } from "@/lib/auth";
import { parseIds } from "@/lib/backlog";
import { dowLabel, nowIn } from "@/lib/dates";
import { countdownText, rangeText, tripDays, tripState } from "@/lib/trip-core";
import { findEvent, getTrip, itemsOf, listTripCategories, refOf, travelersOf } from "@/lib/trips";
import { packTasks } from "@/lib/trip-task";
import { everyoneOf, FOR_ALL, tripFormOpts } from "@/lib/trip-view";

export const dynamic = "force-dynamic";

export default async function PacklistePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ p?: string }> }) {
  const ctx = await requireCtx();
  const t = getTrip(ctx.family.id, Number((await params).id));
  if (!t) notFound();
  const q = await searchParams;
  const today = nowIn(ctx.tz).date, state = tripState(t, today), readOnly = state === "archive";
  const who = travelersOf([t.id]).get(t.id)!, everyone = everyoneOf(ctx.family.id);
  const keys = [...who.userIds.map((i) => `u${i}`), ...who.petIds.map((i) => `p${i}`)];
  const owners: OwnerView[] = [
    ...keys.map((k) => everyone.find((e) => e.key === k)).filter((e) => !!e),
    { key: "", p: FOR_ALL },
  ];
  const opts = tripFormOpts(ctx), bagIds = parseIds(t.bagIds);
  const only = ctx.filterId && keys.includes(`u${ctx.filterId}`) ? `u${ctx.filterId}` : null;
  const me = `u${ctx.user.id}`;
  const focus = q.p && keys.includes(q.p) ? q.p : only ?? (!ctx.isDisplay && keys.includes(me) ? me : keys[0] ?? "");
  const rows = itemsOf(t.id), onList = rows.map((i) => i.listItemId).filter((n) => n !== null);
  const bought = new Map((onList.length ? getDb().select().from(listItems).where(inArray(listItems.id, onList)).all() : []).filter((l) => !l.deleted).map((l) => [l.id, l.checked]));
  const shop = (id: number | null) => (id === null || !bought.has(id) ? null : bought.get(id) ? "bought" as const : "open" as const);
  const items = rows.map((i) => ({ id: i.id, name: i.name, qty: i.qty, phase: i.phase, userId: i.userId, petId: i.petId, categoryId: i.categoryId, bagId: i.bagId, checked: !!i.checkedAt, byChild: i.byChild, shop: shop(i.listItemId) }));
  const days = tripDays(t.fromDate, t.toDate), soon = countdownText(t.fromDate, today);
  const tasks = packTasks(t.id);
  const form = { id: t.id, title: t.title, emoji: t.emoji ?? "", from: t.fromDate, to: t.toDate, place: t.placeName ?? "", lat: t.lat, lon: t.lon, typeIds: parseIds(t.typeIds), bagIds, userIds: who.userIds, petIds: who.petIds, task: tasks.length ? { userIds: tasks.map((c) => c.assigneeId!).filter(Boolean), date: tasks[0].onceDate ?? "", points: tasks[0].points } : undefined };
  // Termin im Kalender verschoben? Nur fragen, nie von allein ändern. Gibt es ihn nicht mehr, bleibt die Packliste einfach bestehen.
  const ref = refOf(t), ev = ref && state === "planned" ? findEvent(ctx.family.id, ref) : null;
  const moved = ev && (ev.from !== t.fromDate || ev.to !== t.toDate) ? ev : null;
  return (
    <>
      <div className="toolbar">
        <Link className="pill round" href="/listen/packen" aria-label="Zurück zu den Packlisten">‹</Link>
        <span className="pill on">{t.emoji} {t.title}</span>
        <span className="tinfo">{dowLabel(t.fromDate)} {rangeText(t.fromDate, t.toDate, today)} · {days === 1 ? "1 Tag" : `${days} Tage`}{t.placeName ? ` · ${t.placeName}` : ""}{state === "planned" ? ` · ${soon ?? "läuft gerade"}` : ""}</span>
        <div className="grow" />
        {ctx.canEdit && !readOnly && (
          <>
            <ModalButton label="Gepäckstücke" title="Gepäckstücke" className="btn small"><BagManager tripId={t.id} bags={opts.bags} bagIds={bagIds} people={opts.people} /></ModalButton>
            <ModalButton label="Bearbeiten" title="Reise bearbeiten" className="btn small">
              <TripForm opts={opts} trip={form} />
            </ModalButton>
          </>
        )}
      </div>
      {moved && (
        <div className="tbanner"><span>📅 Der Termin im Kalender ist jetzt {rangeText(moved.from, moved.to, today)}</span>
          {ctx.canEdit && <ModalButton label="Übernehmen" title="Reise bearbeiten" className="btn primary small"><TripForm opts={opts} trip={{ ...form, from: moved.from, to: moved.to }} note={`Neuer Zeitraum aus dem Termin: ${rangeText(moved.from, moved.to, today)}`} /></ModalButton>}
        </div>
      )}
      {ctx.canEdit && state === "planned" && <Suspense fallback={null}><TripWeather ctx={ctx} trip={t} /></Suspense>}
      {readOnly && <p className="bridge">Diese Packliste ist im Archiv und lässt sich nur ansehen.</p>}
      <TripView
        tripId={t.id} items={items} owners={owners} everyone={everyone} cats={listTripCategories(ctx.family.id).map((c) => ({ id: c.id, name: c.name, emoji: c.emoji }))}
        bags={opts.bags.filter((b) => bagIds.includes(b.id))} canEdit={ctx.canEdit} readOnly={readOnly} kidId={ctx.user.role === "child" ? ctx.user.id : null}
        start={state === "planned" && today >= t.fromDate ? "last" : "pack"} focus={focus} only={only}
      />
    </>
  );
}
