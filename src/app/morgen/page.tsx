import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { choreCompletions, chores, packChecks, timetable } from "@/db/schema";
import { AutoRefresh, Clock } from "@/components/Shell";
import { Avatar } from "@/components/Avatar";
import { ChoreCard } from "@/components/ChoreCard";
import { FrameOverlay } from "@/components/FrameOverlay";
import { getFrameSettings, framePhotoUrls } from "@/lib/frame";
import { MorningEnd, MorningWatcher, PackItem } from "@/components/MorningParts";
import { requireCtx } from "@/lib/auth";
import { colorVars } from "@/lib/colors";
import { allHolidayItems, loadCalItems } from "@/lib/calendar-items";
import { holidaysBetween } from "@/lib/holidays";
import { dowLabel, fmtDM, isoWeekday, nowIn } from "@/lib/dates";
import { clothingHint, getMorningSettings, packItems, weatherInfo } from "@/lib/morning";
import { choreActiveOn, occursOn } from "@/lib/rules";
import { getViewSettings } from "@/lib/view-settings";
import { DoseButton, PetQuick } from "@/components/PetParts";
import { applyAssignees } from "@/lib/pet-core";
import { quickItems } from "@/lib/pet-view";
import { dosesOn, getAbsences, listPets } from "@/lib/pets";
import { getWeather } from "@/lib/weather";
import type { CalItem } from "@/lib/cal";

export const dynamic = "force-dynamic";

const byStart = (a: CalItem, b: CalItem) => (a.allDay ? "" : a.startTime ?? "").localeCompare(b.allDay ? "" : b.startTime ?? "");
const when = (e: CalItem) => (e.allDay || !e.startTime ? "ganztägig" : `${e.startTime}${e.endTime ? `–${e.endTime}` : ""}`);

export default async function MorgenPage({ searchParams }: { searchParams: Promise<{ preview?: string }> }) {
  const ctx = await requireCtx();
  const q = await searchParams;
  const preview = q.preview === "1";
  const now = nowIn(ctx.tz), today = now.date, wd = isoWeekday(today);
  const set = getMorningSettings(), vs = getViewSettings();
  const db = getDb();

  const weather = set.lat !== null && set.lon !== null ? await getWeather(set.lat, set.lon, ctx.tz) : null;
  const own = loadCalItems(ctx, today, today).filter((e) => occursOn(e, today));
  const events = [...own, ...allHolidayItems(today, today, vs)].sort(byStart);
  // Kein Unterricht: Feiertag, Schulferien oder ein Termin mit „Kein Unterricht“ (gilt für die genannten Personen, sonst für alle)
  const groupOff = holidaysBetween(today, today, vs.state)[0]?.name ?? events.find((e) => e.schoolHoliday)?.title ?? null;
  const offReason = (pid: number) => groupOff ?? own.find((e) => e.row?.noSchool && (e.personIds.length === 0 || e.personIds.includes(pid)))?.title ?? null;

  const all = db.select().from(chores).where(eq(chores.familyId, ctx.family.id)).all();
  const pets = listPets(ctx.family.id);
  const petName = (id: number | null) => pets.find((p) => p.id === id)?.name;
  const morning = applyAssignees(all.filter((c) => c.active && c.timeOfDay === "morning" && choreActiveOn(c, today)), today, getAbsences(ctx.family.id));
  const doses = dosesOn(pets.map((p) => p.id), today);
  const comps = morning.length ? db.select().from(choreCompletions).where(and(eq(choreCompletions.date, today), inArray(choreCompletions.choreId, morning.map((c) => c.id)))).all() : [];
  const stateOf = (id: number) => { const c = comps.find((x) => x.choreId === id); return !c ? "open" : c.status === "pending" ? "pending" : "done"; };
  const lessons = db.select().from(timetable).where(and(eq(timetable.familyId, ctx.family.id), eq(timetable.weekday, wd))).all();
  const ids = ctx.people.map((p) => p.id);
  const checks = ids.length ? db.select().from(packChecks).where(and(eq(packChecks.date, today), inArray(packChecks.personId, ids))).all() : [];
  const w = weather ? weatherInfo(weather.code) : null;

  const familyEvents = events.filter((e) => e.personIds.length === 0 && !e.petId);
  const familyChores = morning.filter((c) => c.assigneeId == null);

  return (
    <div className="morning">
      <MorningWatcher settings={set} tz={ctx.tz} mode={preview ? "enter" : "stay"} />
      <header className="mhead">
        <div>
          <div className="mgreet">Guten Morgen!</div>
          <div className="mdate">{dowLabel(today)}, {fmtDM(today)}</div>
        </div>
        <div className="mclock"><Clock tz={ctx.tz} initial={now.time} /></div>
        {weather && w && (
          <div className="mweather" title="Wetter heute">
            <span className="we">{w.emoji}</span>
            <span className="wt"><b>{weather.temp}°</b><small>{w.text} · {weather.min}° / {weather.max}°{weather.rain >= 20 ? ` · Regenrisiko ${weather.rain} %` : ""}</small></span>
            <span className="wh">👕 {clothingHint(weather)}</span>
          </div>
        )}
        <div className="grow" />
        <MorningEnd tz={ctx.tz} preview={preview} />
      </header>
      <div className="mcols">
        {ctx.people.map((p) => {
          const mine = events.filter((e) => e.personIds.includes(p.id));
          const todo = morning.filter((c) => c.assigneeId === p.id);
          const les = lessons.filter((l) => p.inSchool && l.personId === p.id).sort((a, b) => a.startTime.localeCompare(b.startTime));
          const off = les.length ? offReason(p.id) : null;
          const pack = off ? [] : packItems(les);
          const packed = new Set(checks.filter((c) => c.personId === p.id).map((c) => c.item));
          const done = todo.filter((c) => stateOf(c.id) !== "open").length;
          return (
            <section className="mcol" key={p.id} style={colorVars(p.colorKey)} data-person={p.name}>
              <div className="colhead"><Avatar p={p} size="md" /><span>{p.name}</span>{todo.length > 0 && <small>{done}/{todo.length}</small>}</div>
              {les.length > 0 && !off && <div className="msect first">🏫 Schule ab {les[0].startTime}</div>}
              {off && <div className="msect first">🏖️ Keine Schule: {off}</div>}
              {mine.length > 0 && <div className="msect">📅 Termine</div>}
              {mine.map((e) => <div className="mev" key={e.key}><b>{e.emoji ? `${e.emoji} ` : ""}{e.title}</b><small>{when(e)}{e.location ? ` · ${e.location}` : ""}</small></div>)}
              {todo.length > 0 && <div className="msect">☀️ Morgens</div>}
              {todo.map((c) => <ChoreCard key={c.id} choreId={c.id} emoji={c.emoji} title={c.title} date={today} sub={[petName(c.petId) && !c.title.includes(petName(c.petId)!) ? petName(c.petId) : "", c.points ? `+${c.points}` : ""].filter(Boolean).join(" · ")} state={stateOf(c.id) as "open" | "pending" | "done"} disabled={false} />)}
              {les.length > 0 && !off && <div className="msect">📚 Heute in der Schule</div>}
              {(off ? [] : les).map((l) => <div className="mles" key={l.id}><span>{l.emoji}</span><b>{l.subject}</b><small>{l.startTime}{l.room ? ` · ${l.room}` : ""}</small></div>)}
              {pack.length > 0 && <div className="msect">🎒 Schultasche</div>}
              {pack.map((it) => <PackItem key={it} personId={p.id} date={today} item={it} done={packed.has(it)} disabled={false} />)}
              {mine.length + todo.length + (off ? 0 : les.length) === 0 && !off && <p className="hint">Heute nichts Besonderes</p>}
            </section>
          );
        })}
        {pets.map((pt) => {
          const mine = events.filter((e) => e.petId === pt.id), ds = doses.filter((d) => d.petId === pt.id);
          return (
            <section className="mcol mpet" key={`pet${pt.id}`} style={colorVars(pt.colorKey)} data-person={pt.name} data-pet-col={pt.name}>
              <div className="colhead"><Avatar p={{ name: pt.name, colorKey: pt.colorKey, emoji: pt.emoji, photoName: pt.photoName }} size="md" /><span>{pt.name}</span></div>
              <PetQuick petId={pt.id} items={quickItems(pt, today, ctx.tz, ctx.people)} asUserId={ctx.filterId ?? undefined} />
              {ds.length > 0 && <div className="msect">💊 Medikamente</div>}
              {ds.map((d) => <DoseButton key={`${d.medId}${d.time}`} medId={d.medId} slot={d.time} label={`${d.name}${d.dose ? ` · ${d.dose}` : ""}`} sub={d.given ? "Gegeben" : `${d.time} Uhr`} given={d.given} asUserId={ctx.filterId ?? undefined} />)}
              {mine.length > 0 && <div className="msect">📅 Termine</div>}
              {mine.map((e) => <div className="mev" key={e.key}><b>{e.emoji ? `${e.emoji} ` : ""}{e.title}</b><small>{e.petBirthday ? "heute" : when(e)}{e.location ? ` · ${e.location}` : ""}</small></div>)}
            </section>
          );
        })}
        {(familyEvents.length > 0 || familyChores.length > 0) && (
          <section className="mcol" style={colorVars("grey")} data-person="Familie">
            <div className="colhead"><span>👨‍👩‍👧 Familie</span></div>
            {familyEvents.length > 0 && <div className="msect">📅 Termine</div>}
            {familyEvents.map((e) => <div className="mev" key={e.key}><b>{e.emoji ? `${e.emoji} ` : ""}{e.title}</b><small>{e.schoolHoliday ? "Schulferien" : e.holiday ? "Feiertag" : when(e)}{e.location ? ` · ${e.location}` : ""}</small></div>)}
            {familyChores.length > 0 && <div className="msect">☀️ Morgens</div>}
            {familyChores.map((c) => <ChoreCard key={c.id} choreId={c.id} emoji={c.emoji} title={c.title} date={today} sub={c.points ? `+${c.points}` : ""} state={stateOf(c.id) as "open" | "pending" | "done"} disabled={false} />)}
          </section>
        )}
      </div>
      <AutoRefresh />
      {ctx.isDisplay && <FrameOverlay settings={getFrameSettings()} morning={set} photos={framePhotoUrls(ctx.family.id).urls} tz={ctx.tz} />}
    </div>
  );
}
