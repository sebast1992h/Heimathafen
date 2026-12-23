import Link from "next/link";
import { notFound } from "next/navigation";
import { ModalButton } from "@/components/Modal";
import { TripForm } from "@/components/TripForm";
import { BagManager, TripView, type OwnerView } from "@/components/TripParts";
import { requireCtx } from "@/lib/auth";
import { parseIds } from "@/lib/backlog";
import { dowLabel, nowIn } from "@/lib/dates";
import { countdownText, rangeText, tripDays, tripState } from "@/lib/trip-core";
import { getTrip, itemsOf, listTripCategories, travelersOf } from "@/lib/trips";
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
  const items = itemsOf(t.id).map((i) => ({ id: i.id, name: i.name, qty: i.qty, phase: i.phase, userId: i.userId, petId: i.petId, categoryId: i.categoryId, bagId: i.bagId, checked: !!i.checkedAt, byChild: i.byChild }));
  const days = tripDays(t.fromDate, t.toDate), soon = countdownText(t.fromDate, today);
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
              <TripForm opts={opts} trip={{ id: t.id, title: t.title, emoji: t.emoji ?? "", from: t.fromDate, to: t.toDate, place: t.placeName ?? "", typeIds: parseIds(t.typeIds), bagIds, userIds: who.userIds, petIds: who.petIds }} />
            </ModalButton>
          </>
        )}
      </div>
      {readOnly && <p className="bridge">Diese Packliste ist im Archiv und lässt sich nur ansehen.</p>}
      <TripView
        tripId={t.id} items={items} owners={owners} everyone={everyone} cats={listTripCategories(ctx.family.id).map((c) => ({ id: c.id, name: c.name, emoji: c.emoji }))}
        bags={opts.bags.filter((b) => bagIds.includes(b.id))} canEdit={ctx.canEdit} readOnly={readOnly} kidId={ctx.user.role === "child" ? ctx.user.id : null}
        start={state === "planned" && today >= t.fromDate ? "last" : "pack"} focus={focus} only={only}
      />
    </>
  );
}
