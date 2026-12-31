import Link from "next/link";
import { and, eq, inArray } from "drizzle-orm";
import type { ReactNode } from "react";
import { getDb } from "@/db";
import { choreCompletions, chores, mealPlan, packChecks } from "@/db/schema";
import { Avatar } from "@/components/Avatar";
import { Effects } from "@/components/Effects";
import { FxProvider } from "@/components/Fx";
import { effectState } from "@/lib/effects";
import { BoardReturn } from "@/components/BoardReturn";
import { ChoreCard, type SkipInfo } from "@/components/ChoreCard";
import { EveningEnd, EveningWatcher } from "@/components/EveningParts";
import { FrameOverlay } from "@/components/FrameOverlay";
import { HelpButton } from "@/components/HelpParts";
import { PackItem } from "@/components/MorningParts";
import { DoseButton } from "@/components/PetParts";
import { Envelope } from "@/components/Post";
import { AutoRefresh, Clock } from "@/components/Shell";
import { WeatherSource } from "@/components/WeatherSource";
import { requireCtx } from "@/lib/auth";
import { getBoardSettings } from "@/lib/board";
import type { CalItem } from "@/lib/cal";
import { wasRejected } from "@/lib/chore-done";
import { colorVars, markVars } from "@/lib/colors";
import { sortDishes } from "@/lib/courses";
import { addDays, dowLabel, fmtDM, nowIn } from "@/lib/dates";
import { loadDays } from "@/lib/day";
import { dueOn } from "@/lib/due";
import { eveningToday, openPoints, usesMealPlan } from "@/lib/evening";
import { framePhotoUrls, getFrameSettings } from "@/lib/frame";
import { clothingHint, getMorningSettings, weatherInfo } from "@/lib/morning";
import { visibleNotes } from "@/lib/note-core";
import { getNoteSettings, openNotes } from "@/lib/notes";
import { applyAssignees, forPet } from "@/lib/pet-core";
import { dosesOn, getAbsences, listPets } from "@/lib/pets";
import { overNight, startLabel } from "@/lib/rules";
import { departingToday, itemsOf } from "@/lib/trips";
import { getForecast } from "@/lib/weather";

export const dynamic = "force-dynamic";

const SLOTS = [["breakfast", "Frühstück"], ["lunch", "Mittag"], ["dinner", "Abend"]] as const;
const TIME_ORDER = { morning: 0, day: 1, evening: 2 } as const;
const JUST_DONE = 10 * 60_000; // gerade Abgehaktes bleibt kurz stehen, damit ein Fehltipp zurückgeht

/** „Bereit für morgen?“: was morgen ansteht und was dafür heute noch fehlt. Am Wanddisplay abends von selbst, sonst über Aufgaben → ⋯. */
export default async function AbendPage({ searchParams }: { searchParams: Promise<{ preview?: string }> }) {
  const ctx = await requireCtx();
  const auto = ctx.isDisplay && (await searchParams).preview !== "1";
  const now = nowIn(ctx.tz), today = now.date, tomorrow = addDays(today, 1);
  const db = getDb();
  const set = eveningToday(ctx.family.id, today), ms = getMorningSettings();
  const pets = listPets(ctx.family.id);

  // ---- Morgen ----
  const day = loadDays(ctx, tomorrow, tomorrow)(tomorrow);
  const hintsOf = (id: number | null) => day.hints.filter((h) => h.personId === id).map((h) => <div className="hintline" key={h.text}>{`${h.emoji ? `${h.emoji} ` : ""}${h.text}${h.time ? `, ${h.time}` : ""}`}</div>);
  const event = (e: CalItem) => (
    <div className={`mev${e.mark ? " marked" : ""}`} style={markVars(e.mark)} key={e.key}>
      <b>{e.emoji ? `${e.emoji} ` : ""}{e.title}</b>
      <small>{e.schoolHoliday ? "Schulferien" : e.holiday ? "Feiertag" : e.allDay || !e.startTime ? "ganztägig" : `${startLabel(e, tomorrow)}${!overNight(e) && e.endTime ? `–${e.endTime}` : ""}`}{e.location ? ` · ${e.location}` : ""}</small>
    </div>
  );
  const w = ms.lat !== null && ms.lon !== null ? (await getForecast(ms.lat, ms.lon, ctx.tz, tomorrow, tomorrow, today))?.find((d) => d.date === tomorrow) : undefined;
  const meals = db.select().from(mealPlan).where(and(eq(mealPlan.familyId, ctx.family.id), eq(mealPlan.date, tomorrow))).all();
  const noMeal = meals.length === 0 && usesMealPlan(ctx.family.id, today);
  const checks = ctx.people.length ? db.select().from(packChecks).where(and(eq(packChecks.date, tomorrow), inArray(packChecks.personId, ctx.people.map((p) => p.id)))).all() : [];
  // Reise morgen: Koffer packen steht in der Packliste, hier nur der Stand
  const trips = departingToday(ctx.family.id, tomorrow).map((t) => {
    const items = itemsOf(t.id).filter((i) => i.phase !== "last");
    return { t, open: items.filter((i) => !i.checkedAt).length, total: items.length };
  });

  // ---- Heute noch offen ----
  const due = applyAssignees(dueOn(db.select().from(chores).where(and(eq(chores.familyId, ctx.family.id), eq(chores.active, true))).all(), today, today), today, getAbsences(ctx.family.id));
  const comps = due.length ? db.select().from(choreCompletions).where(and(eq(choreCompletions.date, today), inArray(choreCompletions.choreId, due.map((c) => c.id)))).all() : [];
  const comp = (id: number) => comps.find((c) => c.choreId === id);
  const isOpen = (c: (typeof due)[number]) => !comp(c.id);
  const list = due.filter((c) => isOpen(c) || Date.now() - comp(c.id)!.createdAt < JUST_DONE).sort((a, b) => TIME_ORDER[a.timeOfDay] - TIME_ORDER[b.timeOfDay]);
  const doses = dosesOn(pets.map((p) => p.id), today).filter((d) => !d.given);

  const people = ctx.people.map((p) => {
    const school = day.school(p.id), pack = school?.tasche ?? [];
    const packed = new Set(checks.filter((c) => c.personId === p.id).map((c) => c.item));
    const tasks = list.filter((c) => c.assigneeId === p.id);
    return { p, school, pack, packed, tasks, events: day.events.filter((e) => e.personIds.includes(p.id)), todo: pack.filter((i) => !packed.has(i)).length + tasks.filter(isOpen).length };
  });
  const petTasks = list.filter((c) => forPet(c, pets)), shared = list.filter((c) => c.assigneeId == null && !forPet(c, pets));
  const familyEvents = day.events.filter((e) => e.personIds.length === 0);
  const missing = openPoints({
    packs: people.filter((x) => x.pack.some((i) => !x.packed.has(i))).length, trips: trips.filter((x) => x.open > 0).length,
    tasks: list.filter(isOpen).length, doses: doses.length, meal: noMeal,
  });

  const faces = ctx.people.map((p) => ({ id: p.id, name: p.name, colorKey: p.colorKey, emoji: p.emoji, photoName: p.photoName })); // nur, was der Browser braucht
  const nameOf = (id: number | null | undefined) => ctx.people.find((p) => p.id === id)?.name;
  const skipOf = (c: (typeof due)[number]): SkipInfo | undefined => {
    if (!ctx.canEdit || c.tripId || !isOpen(c)) return undefined;
    const name = nameOf(c.assigneeId);
    return name ? { once: !!c.onceDate, person: { name, open: due.filter((x) => x.assigneeId === c.assigneeId && !x.tripId && isOpen(x)).length } } : { once: !!c.onceDate };
  };
  const card = (c: (typeof due)[number]) => {
    const done = comp(c.id), late = c.overdueSince ?? c.carriedSince, pet = pets.find((p) => p.id === c.petId)?.name;
    return (
      <ChoreCard
        key={c.id} choreId={c.id} emoji={c.emoji} title={c.title} date={today} disabled={false}
        sub={[pet && !c.title.includes(pet) ? pet : "", !done && wasRejected(c.id, today) ? "↩ noch einmal ansehen" : "", late && !done ? `überfällig seit ${fmtDM(late)}` : "", c.points ? `+${c.points}` : ""].filter(Boolean).join(" · ")}
        state={!done ? "open" : done.status === "pending" ? "pending" : "done"}
        href={c.tripId ? `/listen/packen/${c.tripId}${c.assigneeId ? `?p=u${c.assigneeId}` : ""}` : undefined}
        ask={c.assigneeId == null && c.points > 0 ? { people: faces, points: c.points } : undefined}
        by={c.assigneeId == null && done ? nameOf(done.pointsUserId ?? done.doneBy) : undefined}
        skip={skipOf(c)}
      />
    );
  };
  const part = (head: string, rows: ReactNode[]) => rows.length > 0 && <><div className="msect">{head}</div>{rows}</>;

  const post = getNoteSettings();
  const mail = post.on ? visibleNotes(openNotes(ctx.family.id, ctx.people), ctx.isDisplay, ctx.user.id) : [];

  return (
    <FxProvider value={effectState(ctx, today)}>
    <div className="morning evening">
      {auto && <EveningWatcher settings={set} tz={ctx.tz} mode="stay" />}
      {ctx.isDisplay && !auto && getBoardSettings().on && <BoardReturn backMin={getBoardSettings().backMin} />}
      <header className="mhead">
        <div>
          <div className="mgreet">Bereit für morgen?</div>
          <div className="mdate">{dowLabel(tomorrow)}, {fmtDM(tomorrow)}</div>
        </div>
        <div className="mclock"><Clock tz={ctx.tz} initial={now.time} /></div>
        {post.on && <Envelope notes={mail} people={faces} isDisplay={ctx.isDisplay} meId={ctx.user.id} canDelete={ctx.canEdit} />}
        {w && (
          <div className="mweather" title="Wetter morgen">
            <span className="we">{weatherInfo(w.code).emoji}</span>
            <span className="wt"><b>{w.max}°</b><small>Morgen: {weatherInfo(w.code).text} · {w.min}° / {w.max}°{w.rain >= 20 ? ` · Regenrisiko ${w.rain} %` : ""}</small></span>
            <span className="wh">👕 {clothingHint({ ...w, temp: w.max })}</span>
            <small className="wsource"><WeatherSource link={!ctx.isDisplay} /></small>
          </div>
        )}
        <div className="grow" />
        {!ctx.isDisplay && <HelpButton viewer={{ kid: ctx.user.role === "child", canEdit: ctx.canEdit }} />}
        <EveningEnd tz={ctx.tz} auto={auto} />
      </header>
      <div className={`emissing${missing.length ? "" : " ok"}`} role="status">
        {missing.length ? <><b>Es fehlt noch:</b>{missing.map((m) => <span key={m}>{m}</span>)}</> : <b>Alles bereit für morgen 🎉</b>}
      </div>
      <div className="mcols">
        {people.map(({ p, school, pack, packed, tasks, events, todo }) => (
          <section className="mcol" key={p.id} style={colorVars(p.colorKey)} data-person={p.name}>
            <div className="colhead"><Avatar p={p} size="md" /><span>{p.name}</span><small>{todo ? `noch ${todo}` : "✓ bereit"}</small></div>
            {hintsOf(p.id)}
            {school?.beginn && <div className="msect first">🏫 Schule {school.beginn}–{school.ende}</div>}
            {school?.frei_wegen && <div className="msect first">🏖️ Keine Schule: {school.frei_wegen}</div>}
            {part("📅 Morgen", events.map(event))}
            {part("🎒 Schultasche für morgen", pack.map((it) => <PackItem key={it} personId={p.id} date={tomorrow} item={it} done={packed.has(it)} disabled={false} />))}
            {part("📋 Heute noch offen", tasks.map(card))}
            {!school && events.length + tasks.length + hintsOf(p.id).length === 0 && <p className="hint">Morgen nichts Besonderes</p>}
          </section>
        ))}
        {petTasks.length + doses.length > 0 && (
          <section className="mcol" style={colorVars("mint")} data-person="Tiere">
            <div className="colhead"><span>🐾 Tiere</span><small>noch {petTasks.filter(isOpen).length + doses.length}</small></div>
            {part("📋 Heute noch offen", petTasks.map(card))}
            {part("💊 Medikamente", doses.map((d) => <DoseButton key={`${d.medId}${d.time}`} medId={d.medId} slot={d.time} label={`${pets.find((p) => p.id === d.petId)?.name}: ${d.name}${d.dose ? ` · ${d.dose}` : ""}`} sub={`${d.time} Uhr`} given={false} />))}
          </section>
        )}
        <section className="mcol" style={colorVars("grey")} data-person="Familie">
          <div className="colhead"><span>👨‍👩‍👧 Familie</span></div>
          {hintsOf(null)}
          {trips.map(({ t, open, total }) => (
            <Link className="mev elink" key={t.id} href={`/listen/packen/${t.id}`}>
              <b>🧳 Morgen geht’s los: {t.title}</b><small>{open ? `Noch ${open} von ${total} einpacken` : "Alles eingepackt"} ›</small>
            </Link>
          ))}
          {part("📅 Morgen", familyEvents.map(event))}
          {part("🍽️ Essen morgen", meals.length
            ? SLOTS.flatMap(([slot, label]) => { const d = sortDishes(meals.filter((m) => m.slot === slot)); return d.length ? [<div className="mev" key={slot}><b>{d.map((m) => m.title).join(", ")}</b><small>{label}</small></div>] : []; })
            : noMeal ? [<Link className="mev elink todo" key="plan" href={`/essen?d=${tomorrow}`}><b>Noch nichts geplant</b><small>Jetzt planen ›</small></Link>] : [])}
          {part("📋 Heute noch offen", shared.map(card))}
          {trips.length + familyEvents.length + meals.length + shared.length + hintsOf(null).length === 0 && !noMeal && <p className="hint">Morgen nichts Besonderes</p>}
        </section>
      </div>
      <AutoRefresh />
      {ctx.isDisplay && <FrameOverlay settings={getFrameSettings()} morning={ms} evening={set} photos={(await framePhotoUrls(ctx.family.id)).urls} tz={ctx.tz} mail={mail.length > 0} />}
    </div>
    <Effects />
    </FxProvider>
  );
}
