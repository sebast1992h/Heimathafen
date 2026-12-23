import Link from "next/link";
import { redirect } from "next/navigation";
import { ProgressBar } from "@/components/ExpeditionParts";
import { ListTabs } from "@/components/ListTabs";
import { ModalButton, OpenModal } from "@/components/Modal";
import { TripForm, type TripFormData } from "@/components/TripForm";
import { requireCtx, type Ctx } from "@/lib/auth";
import { parseIds } from "@/lib/backlog";
import { colorVars } from "@/lib/colors";
import { nowIn } from "@/lib/dates";
import { countdownText, percent, rangeText, TRIP, tripState, type TripState } from "@/lib/trip-core";
import { parseTitle } from "@/lib/prefix";
import { findEvent, listTrips, refOf, travelersOf, tripCounts } from "@/lib/trips";
import { everyoneOf, tripFormOpts } from "@/lib/trip-view";

export const dynamic = "force-dynamic";

/** Vorbelegung aus einem Termin (?neu=…): Titel, Zeitraum, Ort und Personen. */
function fromEvent(ctx: Ctx, ref: string): TripFormData | null {
  const e = findEvent(ctx.family.id, ref);
  if (!e) return null;
  const g = e.google?.mode === "family" ? parseTitle(e.title, ctx.people) : null;
  const ids = (g ? g.personIds : e.google ? (e.google.ownerUserId ? [e.google.ownerUserId] : []) : parseIds(e.personIds)).filter((i) => ctx.people.some((p) => p.id === i));
  return {
    title: (g?.title ?? e.title).slice(0, 60), emoji: e.emoji && e.emoji !== "📅" ? e.emoji : "", from: e.from, to: e.to, place: e.location ?? "", typeIds: [], bagIds: [],
    userIds: ids.length ? ids : ctx.people.map((p) => p.id), petIds: e.petId ? [e.petId] : [], link: ref,
  };
}

export default async function PackenPage({ searchParams }: { searchParams: Promise<{ neu?: string }> }) {
  const ctx = await requireCtx();
  const neu = (await searchParams).neu;
  const today = nowIn(ctx.tz).date;
  const all = listTrips(ctx.family.id), ids = all.map((t) => t.id);
  const counts = tripCounts(ids), who = travelersOf(ids), people = everyoneOf(ctx.family.id);
  const by = (s: TripState) => all.filter((t) => tripState(t, today) === s);
  const planned = by("planned"), review = by("review").reverse(), archive = by("archive").reverse();
  const last = all[all.length - 1];
  const existing = neu ? all.find((t) => refOf(t) === neu) : undefined;
  if (existing) redirect(`/listen/packen/${existing.id}`);
  const draft = neu && ctx.canEdit ? fromEvent(ctx, neu) : null;
  const card = (t: (typeof all)[number], state: TripState) => {
    const c = counts.get(t.id)!, w = who.get(t.id)!;
    const faces = [...w.userIds.map((i) => `u${i}`), ...w.petIds.map((i) => `p${i}`)].map((k) => people.find((x) => x.key === k)?.p).filter((p) => !!p);
    const soon = countdownText(t.fromDate, today);
    return (
      <Link key={t.id} className="expcard" href={`/listen/packen/${t.id}`} style={colorVars(state === "planned" ? t.colorKey : "grey")}>
        <b>{t.emoji} {t.title}</b>
        <small className="tdate">{rangeText(t.fromDate, t.toDate, today)}{state !== "planned" ? "" : ` · ${soon ?? "läuft gerade"}`}</small>
        <ProgressBar percent={percent(c)} label={`${t.title}: ${c.done} von ${c.total} erledigt`} />
        <small>{c.done} von {c.total} erledigt · {faces.map((p) => p.name).join(", ")}</small>
      </Link>
    );
  };
  return (
    <div className="pscroll">
      <div className="toolbar">
        <ListTabs on="packen" canEdit={ctx.canEdit} />
        <div className="grow" />
        {ctx.canEdit && (
          <ModalButton label={`+ Neue ${TRIP.one}`} title={`Neue ${TRIP.one}`} className="btn primary small">
            <TripForm opts={tripFormOpts(ctx)} trip={{ title: "", emoji: "", from: "", to: "", place: "", typeIds: [], bagIds: [], userIds: ctx.people.map((p) => p.id), petIds: last ? who.get(last.id)!.petIds : [] }} />
          </ModalButton>
        )}
      </div>
      {draft && <OpenModal title={`Neue ${TRIP.one}`} back="/listen/packen"><TripForm opts={tripFormOpts(ctx)} trip={draft} note={`Aus dem Termin „${draft.title}“ übernommen`} /></OpenModal>}
      {all.length === 0 && <p className="empty">Noch keine {TRIP.one}. {ctx.canEdit ? `Mit „+ Neue ${TRIP.one}“ planst du die erste Reise oder den nächsten Ausflug.` : "Ein Elternteil kann eine anlegen."}</p>}
      {planned.length > 0 && <><h3 className="sect tsect">Geplant</h3><div className="expgrid">{planned.map((t) => card(t, "planned"))}</div></>}
      {review.length > 0 && <><h3 className="sect tsect">Gerade vorbei</h3><div className="expgrid">{review.map((t) => card(t, "review"))}</div></>}
      {archive.length > 0 && <><h3 className="sect tsect">Archiv</h3><div className="expgrid">{archive.map((t) => card(t, "archive"))}</div></>}
    </div>
  );
}
