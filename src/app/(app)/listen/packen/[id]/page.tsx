import { More } from "@/components/Compact";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { listItems } from "@/db/schema";
import { ModalButton, OpenModal } from "@/components/Modal";
import { TripForm } from "@/components/TripForm";
import { BagManager, TripView, type OwnerView } from "@/components/TripParts";
import { ArchiveButtons, TripReview } from "@/components/TripReview";
import { TripWeather } from "@/components/TripWeather";
import { requireCtx } from "@/lib/auth";
import { parseIds } from "@/lib/backlog";
import { dowLabel, nowIn } from "@/lib/dates";
import { canRestore, countdownText, dropPlan, rangeText, tripDays, tripState } from "@/lib/trip-core";
import { findEvent, getTrip, itemsOf, listGear, listTripCategories, refOf, travelersOf } from "@/lib/trips";
import { packTasks } from "@/lib/trip-task";
import { everyoneOf, FOR_ALL, tripFormOpts } from "@/lib/trip-view";

export const dynamic = "force-dynamic";

export default async function PacklistePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ p?: string; rueckblick?: string }> }) {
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
  const items = rows.map((i) => ({ id: i.id, name: i.name, qty: i.qty, phase: i.phase, userId: i.userId, petId: i.petId, categoryId: i.categoryId, bagId: i.bagId, checked: !!i.checkedAt, byChild: i.byChild, unused: i.unused, shop: shop(i.listItemId) }));
  const days = tripDays(t.fromDate, t.toDate), soon = countdownText(t.fromDate, today);
  const tasks = packTasks(t.id);
  const form = { id: t.id, title: t.title, emoji: t.emoji ?? "", from: t.fromDate, to: t.toDate, place: t.placeName ?? "", lat: t.lat, lon: t.lon, typeIds: parseIds(t.typeIds), bagIds, userIds: who.userIds, petIds: who.petIds, task: tasks.length ? { userIds: tasks.map((c) => c.assigneeId!).filter(Boolean), date: tasks[0].onceDate ?? "", points: tasks[0].points } : undefined };
  // Termin im Kalender verschoben? Nur fragen, nie von allein ändern. Gibt es ihn nicht mehr, bleibt die Packliste einfach bestehen.
  const ref = refOf(t), ev = ref && state === "planned" ? findEvent(ctx.family.id, ref) : null;
  const moved = ev && (ev.from !== t.fromDate || ev.to !== t.toDate) ? ev : null;
  // Rückblick: nach der Reise, solange noch keiner gespeichert ist (auch nachträglich aus dem Archiv)
  const mayReview = ctx.canEdit && today > t.toDate && !t.reviewedAt;
  const review = () => {
    const types = opts.types.filter((x) => form.typeIds.includes(x.id)), gone = new Map(listGear(ctx.family.id).map((g) => [g.id, dropPlan(g, form.typeIds)]));
    const drops: Record<number, string> = {};
    for (const [id, plan] of gone) if (plan) drops[id] = plan === "delete" ? "ganz aus den Vorlagen nehmen" : `bei ${types.filter((x) => plan.types.includes(x.id)).map((x) => `„${x.name}“`).join(" und ")} weglassen`;
    return <TripReview tripId={t.id} owners={[owners.at(-1)!, ...owners.slice(0, -1)]} drops={drops} types={types}
      items={rows.filter((i) => i.phase !== "before").map((i) => { const k = i.userId ? `u${i.userId}` : i.petId ? `p${i.petId}` : ""; return { id: i.id, name: i.name, owner: keys.includes(k) ? k : "", gearId: i.gearId, unused: i.unused }; })} />;
  };
  return (
    <>
      <div className="toolbar">
        <Link className="pill round" href="/listen/packen" aria-label="Zurück zu den Packlisten">‹</Link>
        <span className="pill on titlepill">{t.emoji} {t.title}</span>
        <span className="tinfo">{dowLabel(t.fromDate)} {rangeText(t.fromDate, t.toDate, today)} · {days === 1 ? "1 Tag" : `${days} Tage`}{t.placeName ? ` · ${t.placeName}` : ""}{state === "planned" ? ` · ${soon ?? "läuft gerade"}` : ""}</span>
        <div className="grow" />
        {ctx.canEdit && !readOnly && (
          <More>
            <ModalButton label="Gepäckstücke" title="Gepäckstücke" className="btn small"><BagManager tripId={t.id} bags={opts.bags} bagIds={bagIds} people={opts.people} /></ModalButton>
            <ModalButton label="Bearbeiten" title="Reise bearbeiten" className="btn small">
              <TripForm opts={opts} trip={form} />
            </ModalButton>
          </More>
        )}
      </div>
      {mayReview && q.rueckblick && <OpenModal title={`Rückblick: ${t.title}`} back={`/listen/packen/${t.id}`}>{review()}</OpenModal>}
      {state === "review" && mayReview && (
        <div className="tbanner"><span>👋 Schön, dass ihr wieder da seid. Was war zu viel, was hat gefehlt?</span>
          <ModalButton label="Rückblick starten" title={`Rückblick: ${t.title}`} className="btn primary small">{review()}</ModalButton>
        </div>
      )}
      {moved && (
        <div className="tbanner"><span>📅 Der Termin im Kalender ist jetzt {rangeText(moved.from, moved.to, today)}</span>
          {ctx.canEdit && <ModalButton label="Übernehmen" title="Reise bearbeiten" className="btn primary small"><TripForm opts={opts} trip={{ ...form, from: moved.from, to: moved.to }} note={`Neuer Zeitraum aus dem Termin: ${rangeText(moved.from, moved.to, today)}`} /></ModalButton>}
        </div>
      )}
      {ctx.canEdit && state === "planned" && <Suspense fallback={null}><TripWeather ctx={ctx} trip={t} /></Suspense>}
      {readOnly && (
        <div className="tbanner"><span>🗄️ Diese Packliste ist im Archiv und lässt sich nur ansehen.</span>
          {ctx.canEdit && <>
            <Link className="btn primary small" href={`/listen/packen?kopie=${t.id}`}>Als Kopie neu starten</Link>
            {mayReview && <ModalButton label="Rückblick nachholen" title={`Rückblick: ${t.title}`} className="btn small">{review()}</ModalButton>}
            <ArchiveButtons tripId={t.id} title={t.title} restorable={canRestore(t.toDate, today)} />
          </>}
        </div>
      )}
      <TripView
        tripId={t.id} items={items} owners={owners} everyone={everyone} cats={listTripCategories(ctx.family.id).map((c) => ({ id: c.id, name: c.name, emoji: c.emoji }))}
        bags={opts.bags.filter((b) => bagIds.includes(b.id))} canEdit={ctx.canEdit} readOnly={readOnly} kidId={ctx.user.role === "child" ? ctx.user.id : null}
        start={state === "planned" && today >= t.fromDate ? "last" : "pack"} focus={focus} only={only}
      />
    </>
  );
}
