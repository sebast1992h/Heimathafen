import { wasRejected } from "@/lib/chore-done";
import { dueOn } from "@/lib/due";
import { Fragment } from "react";
import Link from "next/link";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { choreCompletions, chores, packChecks, timetable } from "@/db/schema";
import { AutoRefresh, Clock } from "@/components/Shell";
import { Avatar } from "@/components/Avatar";
import { FxProvider } from "@/components/Fx";
import { Effects } from "@/components/Effects";
import { effectState } from "@/lib/effects";
import { WeatherSource } from "@/components/WeatherSource";
import { ChoreCard } from "@/components/ChoreCard";
import { FrameOverlay } from "@/components/FrameOverlay";
import { HelpButton } from "@/components/HelpParts";
import { getFrameSettings, framePhotoUrls } from "@/lib/frame";
import { MorningEnd, MorningWatcher, PackItem, TripPackItem } from "@/components/MorningParts";
import { requireCtx } from "@/lib/auth";
import { cardStates } from "@/lib/cards";
import { colorVars, markVars } from "@/lib/colors";
import { Envelope } from "@/components/Post";
import { visibleNotes } from "@/lib/note-core";
import { getNoteSettings, openNotes } from "@/lib/notes";
import { allHolidayItems, loadCalItems } from "@/lib/calendar-items";
import { holidaysBetween } from "@/lib/holidays";
import { dowLabel, fmtDM, isoWeekday, nowIn } from "@/lib/dates";
import { clothingHint, getMorningSettings, packItems, weatherInfo } from "@/lib/morning";
import { dayHints } from "@/lib/rule-core";
import { daySpan, occursOn, overNight } from "@/lib/rules";
import { getViewSettings } from "@/lib/view-settings";
import { DoseButton, PetQuick } from "@/components/PetParts";
import { applyAssignees, forPet } from "@/lib/pet-core";
import { quickItems } from "@/lib/pet-view";
import { dosesOn, getAbsences, listPets } from "@/lib/pets";
import { departingToday, itemsOf, travelersOf } from "@/lib/trips";
import { getWeather } from "@/lib/weather";
import type { CalItem } from "@/lib/cal";

export const dynamic = "force-dynamic";

// Was über Nacht vom Vortag kommt, sortiert nach ganz vorne
const byStart = (d: string) => { const k = (e: CalItem) => (e.allDay || !e.startTime ? "" : daySpan(e, d).from); return (a: CalItem, b: CalItem) => k(a).localeCompare(k(b)); };
const when = (e: CalItem, d: string) => (e.allDay || !e.startTime ? "ganztägig" : overNight(e) && d > e.date ? `bis ${e.endTime}` : `${e.startTime}${e.endTime ? `–${e.endTime}` : ""}`);

export default async function MorgenPage({ searchParams }: { searchParams: Promise<{ preview?: string }> }) {
  const ctx = await requireCtx();
  const q = await searchParams;
  const preview = q.preview === "1";
  const now = nowIn(ctx.tz), today = now.date, wd = isoWeekday(today);
  const trips = departingToday(ctx.family.id, today), ms = getMorningSettings(), set = { ...ms, weekend: ms.weekend || trips.length > 0 }, vs = getViewSettings();
  const db = getDb();

  const weather = set.lat !== null && set.lon !== null ? await getWeather(set.lat, set.lon, ctx.tz) : null;
  const own = loadCalItems(ctx, today, today).filter((e) => occursOn(e, today));
  const listed = [...own, ...allHolidayItems(today, today, vs)].sort(byStart(today));
  const hints = dayHints(listed, today);
  const events = listed.filter((e) => !e.hidden);
  const hintsOf = (pid: number | null) => hints.filter((h) => h.personId === pid).map((h) => <div className="hintline" key={h.text}>{`${h.emoji ? `${h.emoji} ` : ""}${h.text}${h.time ? `, ${h.time}` : ""}`}</div>);
  // Kein Unterricht: Feiertag, Schulferien oder ein Termin mit „Kein Unterricht“ (gilt für die genannten Personen, sonst für alle)
  const groupOff = holidaysBetween(today, today, vs.state)[0]?.name ?? events.find((e) => e.schoolHoliday)?.title ?? null;
  const offReason = (pid: number) => groupOff ?? own.find((e) => (e.row?.noSchool && (e.personIds.length === 0 || e.personIds.includes(pid))) || (e.offFor && (e.offFor.length === 0 || e.offFor.includes(pid))))?.title ?? null;

  const all = db.select().from(chores).where(eq(chores.familyId, ctx.family.id)).all();
  const pets = listPets(ctx.family.id);
  const petName = (id: number | null) => pets.find((p) => p.id === id)?.name;
  // Morgens zu tun: die Aufgaben vom Morgen und alles Überfällige, egal zu welcher Tageszeit es gehört
  const lateSince = (c: { carriedSince?: string; overdueSince: string | null }) => c.carriedSince ?? c.overdueSince;
  const morning = applyAssignees(dueOn(all.filter((c) => c.active), today, today).filter((c) => c.timeOfDay === "morning" || lateSince(c)), today, getAbsences(ctx.family.id));
  const doses = dosesOn(pets.map((p) => p.id), today);
  const comps = morning.length ? db.select().from(choreCompletions).where(and(eq(choreCompletions.date, today), inArray(choreCompletions.choreId, morning.map((c) => c.id)))).all() : [];
  const stateOf = (id: number) => { const c = comps.find((x) => x.choreId === id); return !c ? "open" : c.status === "pending" ? "pending" : "done"; };
  const lessons = db.select().from(timetable).where(and(eq(timetable.familyId, ctx.family.id), eq(timetable.weekday, wd))).all();
  const ids = ctx.people.map((p) => p.id);
  const checks = ids.length ? db.select().from(packChecks).where(and(eq(packChecks.date, today), inArray(packChecks.personId, ids))).all() : [];
  // Abreisetag: was ist kurz vor Abfahrt noch zu tun?
  const tripRows = trips.map((t) => ({ t, items: itemsOf(t.id), who: travelersOf([t.id]).get(t.id)! }));
  const tripPart = (owner: { userId?: number; petId?: number }) => tripRows.map(({ t, items, who }) => {
    const mine = items.filter((i) => owner.userId ? i.userId === owner.userId && who.userIds.includes(owner.userId) : owner.petId ? i.petId === owner.petId && who.petIds.includes(owner.petId)
      : !(i.userId && who.userIds.includes(i.userId)) && !(i.petId && who.petIds.includes(i.petId)));
    const open = mine.filter((i) => i.phase !== "last" && !i.checkedAt), last = mine.filter((i) => i.phase === "last");
    if (!open.length && !last.length) return null;
    return (
      <Fragment key={t.id}>
        {open.length > 0 && <div className="msect">⚠️ Noch einpacken{trips.length > 1 ? ` (${t.title})` : ""}</div>}
        {open.slice(0, 6).map((i) => <TripPackItem key={i.id} id={i.id} name={i.name} qty={i.qty} done={false} />)}
        {open.length > 6 && <Link className="tmore" href={`/listen/packen/${t.id}`}>und {open.length - 6} weitere ›</Link>}
        {last.length > 0 && <div className="msect">🧳 Kurz vor Abfahrt{trips.length > 1 ? ` (${t.title})` : ""}</div>}
        {last.map((i) => <TripPackItem key={i.id} id={i.id} name={i.name} qty={i.qty} done={!!i.checkedAt} />)}
      </Fragment>
    );
  });
  const familyTrip = tripPart({}).filter(Boolean);
  const w = weather ? weatherInfo(weather.code) : null;

  // Am gemeinsamen Display steht jede Karte in der Spalte ihrer Person, ein angemeldetes Kind sieht nur die eigene
  const cards = cardStates(ctx.family.id).filter((s) => s.card.startsOn <= today);
  const cardsOf = (pid: number) => !ctx.isDisplay && !ctx.canEdit && pid !== ctx.user.id ? [] : cards.flatMap((s) => s.tracks
    .filter((t) => t.userIds.includes(pid) && !t.finished && !t.broken)
    .map((t) => ({ id: s.card.id, text: `${s.card.emoji ?? "🗺️"} ${s.card.title}: noch ${s.card.days - t.streak} ${s.card.days - t.streak === 1 ? "Tag" : "Tage"}${s.paused ? " (pausiert)" : ""}` })));
  const familyEvents = events.filter((e) => e.personIds.length === 0 && !e.petId);
  // Tieraufgaben ohne Person stehen beim Tier (wie in Tafel und Aufgabenansicht), nicht noch einmal bei „Familie“
  const familyChores = morning.filter((c) => c.assigneeId == null && !forPet(c, pets));
  const since = (c: (typeof morning)[number]) => [stateOf(c.id) === "open" && wasRejected(c.id, today) ? "↩ noch einmal ansehen" : "", lateSince(c) ? `seit ${fmtDM(lateSince(c)!)}` : ""].filter(Boolean).join(" · ");
  const faces = ctx.people.map((p) => ({ id: p.id, name: p.name, colorKey: p.colorKey, emoji: p.emoji, photoName: p.photoName })); // nur, was der Browser braucht
  const byName = (id: number) => { const c = comps.find((x) => x.choreId === id); return ctx.people.find((p) => p.id === (c?.pointsUserId ?? c?.doneBy))?.name; };

  // Karten ohne feste Person: Überfälliges zuerst, beim Abhaken wird gefragt, wer es war
  const shared = (rows: typeof morning) => ([["⏰ Überfällig", rows.filter(lateSince)], ["☀️ Morgens", rows.filter((c) => !lateSince(c))]] as const).map(([head, list]) => list.length > 0 && (
    <Fragment key={head}>
      <div className="msect">{head}</div>
      {list.map((c) => <ChoreCard key={c.id} choreId={c.id} emoji={c.emoji} title={c.title} date={today} sub={[since(c), c.points ? `+${c.points}` : ""].filter(Boolean).join(" · ")} state={stateOf(c.id) as "open" | "pending" | "done"} disabled={false}
        ask={c.points > 0 ? { people: faces, points: c.points } : undefined} by={byName(c.id)} />)}
    </Fragment>
  ));

  const post = getNoteSettings();
  const mail = post.on ? visibleNotes(openNotes(ctx.family.id, ctx.people), ctx.isDisplay, ctx.user.id) : [];

  return (
    <FxProvider value={effectState(ctx, today)}>
    <div className="morning">
      <MorningWatcher settings={set} tz={ctx.tz} mode={preview ? "enter" : "stay"} />
      <header className="mhead">
        <div>
          <div className="mgreet">Guten Morgen!</div>
          <div className="mdate">{dowLabel(today)}, {fmtDM(today)}</div>
        </div>
        <div className="mclock"><Clock tz={ctx.tz} initial={now.time} /></div>
        {post.on && <Envelope notes={mail} people={faces} isDisplay={ctx.isDisplay} meId={ctx.user.id} canDelete={ctx.canEdit} />}
        {weather && w && (
          <div className="mweather" title="Wetter heute">
            <span className="we">{w.emoji}</span>
            <span className="wt"><b>{weather.temp}°</b><small>{w.text} · {weather.min}° / {weather.max}°{weather.rain >= 20 ? ` · Regenrisiko ${weather.rain} %` : ""}</small></span>
            <span className="wh">👕 {clothingHint(weather)}</span>
            <small className="wsource"><WeatherSource link={!ctx.isDisplay} /></small>
          </div>
        )}
        {tripRows.map(({ t, items }) => { const l = items.filter((i) => i.phase === "last"); return (
          <Link className="mweather mtrip" key={t.id} href={`/listen/packen/${t.id}`}>
            <span className="we">🧳</span><span className="wt"><b>Heute geht’s los: {t.title}</b><small>Kurz vor Abfahrt: {l.filter((i) => i.checkedAt).length} von {l.length} erledigt</small></span>
          </Link>
        ); })}
        <div className="grow" />
        {!ctx.isDisplay && <HelpButton viewer={{ kid: ctx.user.role === "child", canEdit: ctx.canEdit }} />}
        <MorningEnd tz={ctx.tz} preview={preview} />
      </header>
      <div className="mcols">
        {ctx.people.map((p) => {
          const mine = events.filter((e) => e.personIds.includes(p.id));
          const todo = morning.filter((c) => c.assigneeId === p.id);
          const late = todo.filter(lateSince), fresh = todo.filter((c) => !lateSince(c));
          const card = (c: (typeof todo)[number]) => <ChoreCard key={c.id} choreId={c.id} emoji={c.emoji} title={c.title} date={today} sub={[petName(c.petId) && !c.title.includes(petName(c.petId)!) ? petName(c.petId) : "", since(c), c.points ? `+${c.points}` : ""].filter(Boolean).join(" · ")} state={stateOf(c.id) as "open" | "pending" | "done"} disabled={false} />;
          const les = lessons.filter((l) => p.inSchool && l.personId === p.id).sort((a, b) => a.startTime.localeCompare(b.startTime));
          const off = les.length ? offReason(p.id) : null;
          const pack = off ? [] : packItems(les);
          const packed = new Set(checks.filter((c) => c.personId === p.id).map((c) => c.item));
          const done = todo.filter((c) => stateOf(c.id) !== "open").length;
          return (
            <section className="mcol" key={p.id} style={colorVars(p.colorKey)} data-person={p.name}>
              <div className="colhead"><Avatar p={p} size="md" /><span>{p.name}</span>{todo.length > 0 && <small>{done}/{todo.length}</small>}</div>
              {hintsOf(p.id)}
              {les.length > 0 && !off && <div className="msect first">🏫 Schule ab {les[0].startTime}</div>}
              {off && <div className="msect first">🏖️ Keine Schule: {off}</div>}
              {mine.length > 0 && <div className="msect">📅 Termine</div>}
              {mine.map((e) => <div className={`mev${e.mark ? " marked" : ""}`} style={markVars(e.mark)} key={e.key}><b>{e.emoji ? `${e.emoji} ` : ""}{e.title}</b><small>{when(e, today)}{e.location ? ` · ${e.location}` : ""}</small></div>)}
              {late.length > 0 && <div className="msect">⏰ Überfällig</div>}
              {late.map(card)}
              {fresh.length > 0 && <div className="msect">☀️ Morgens</div>}
              {fresh.map(card)}
              {les.length > 0 && !off && <div className="msect">📚 Heute in der Schule</div>}
              {(off ? [] : les).map((l) => <div className="mles" key={l.id}><span>{l.emoji}</span><b>{l.subject}</b><small>{l.startTime}{l.room ? ` · ${l.room}` : ""}</small></div>)}
              {pack.length > 0 && <div className="msect">🎒 Schultasche</div>}
              {pack.map((it) => <PackItem key={it} personId={p.id} date={today} item={it} done={packed.has(it)} disabled={false} />)}
              {cardsOf(p.id).map((c) => <div className="mles" key={`card${c.id}`}><b>{c.text}</b></div>)}
              {tripPart({ userId: p.id })}
              {mine.length + todo.length + (off ? 0 : les.length) + hintsOf(p.id).length === 0 && !off && !tripRows.some((r) => r.who.userIds.includes(p.id)) && <p className="hint">Heute nichts Besonderes</p>}
            </section>
          );
        })}
        {pets.map((pt) => {
          const mine = events.filter((e) => e.petId === pt.id), ds = doses.filter((d) => d.petId === pt.id);
          // Was als Aufgabe auf der Seite steht, braucht nicht zusätzlich den Schnellknopf
          const tasks = morning.filter((c) => forPet(c, [pt])), covered = new Set(morning.filter((c) => c.petId === pt.id).map((c) => c.petKind));
          return (
            <section className="mcol mpet" key={`pet${pt.id}`} style={colorVars(pt.colorKey)} data-person={pt.name} data-pet-col={pt.name}>
              <div className="colhead"><Avatar p={{ name: pt.name, colorKey: pt.colorKey, emoji: pt.emoji, photoName: pt.photoName }} size="md" /><span>{pt.name}</span></div>
              {shared(tasks)}
              <PetQuick petId={pt.id} items={quickItems(pt, today, ctx.tz, ctx.people).filter((i) => !covered.has(i.kind))} asUserId={ctx.filterId ?? undefined} people={faces} />
              {ds.length > 0 && <div className="msect">💊 Medikamente</div>}
              {ds.map((d) => <DoseButton key={`${d.medId}${d.time}`} medId={d.medId} slot={d.time} label={`${d.name}${d.dose ? ` · ${d.dose}` : ""}`} sub={d.given ? "Gegeben" : `${d.time} Uhr`} given={d.given} asUserId={ctx.filterId ?? undefined} />)}
              {mine.length > 0 && <div className="msect">📅 Termine</div>}
              {mine.map((e) => <div className={`mev${e.mark ? " marked" : ""}`} style={markVars(e.mark)} key={e.key}><b>{e.emoji ? `${e.emoji} ` : ""}{e.title}</b><small>{e.petBirthday ? "heute" : when(e, today)}{e.location ? ` · ${e.location}` : ""}</small></div>)}
              {tripPart({ petId: pt.id })}
            </section>
          );
        })}
        {(familyEvents.length > 0 || familyChores.length > 0 || familyTrip.length > 0 || hintsOf(null).length > 0) && (
          <section className="mcol" style={colorVars("grey")} data-person="Familie">
            <div className="colhead"><span>👨‍👩‍👧 Familie</span></div>
            {hintsOf(null)}
            {familyEvents.length > 0 && <div className="msect">📅 Termine</div>}
            {familyEvents.map((e) => <div className={`mev${e.mark ? " marked" : ""}`} style={markVars(e.mark)} key={e.key}><b>{e.emoji ? `${e.emoji} ` : ""}{e.title}</b><small>{e.schoolHoliday ? "Schulferien" : e.holiday ? "Feiertag" : when(e, today)}{e.location ? ` · ${e.location}` : ""}</small></div>)}
            {shared(familyChores)}
            {familyTrip}
          </section>
        )}
      </div>
      <AutoRefresh />
      {ctx.isDisplay && <FrameOverlay settings={getFrameSettings()} morning={set} photos={(await framePhotoUrls(ctx.family.id)).urls} tz={ctx.tz} mail={mail.length > 0} />}
    </div>
    <Effects />
    </FxProvider>
  );
}
