import Link from "next/link";
import { redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { choreCompletions, chores, mealPlan, recipes } from "@/db/schema";
import { Avatar } from "@/components/Avatar";
import { ChoreCard } from "@/components/ChoreCard";
import { DoseButton } from "@/components/PetParts";
import { Sym } from "@/components/Sym";
import { requireCtx } from "@/lib/auth";
import { getBoardSettings } from "@/lib/board";
import type { CalItem } from "@/lib/cal";
import { allHolidayItems, loadCalItems } from "@/lib/calendar-items";
import { colorVars, markVars } from "@/lib/colors";
import { MAIN_COURSE, sortDishes } from "@/lib/courses";
import { addDays, dowLabel, fmtDM, nowIn } from "@/lib/dates";
import { dueOn } from "@/lib/due";
import { applyAssignees, forPet } from "@/lib/pet-core";
import { dosesOn, getAbsences, listPets } from "@/lib/pets";
import { dayHints } from "@/lib/rule-core";
import { daySpan, occursOn, startLabel } from "@/lib/rules";
import { dishSymbol } from "@/lib/symbols";
import { getViewSettings } from "@/lib/view-settings";

export const dynamic = "force-dynamic";

const SLOTS = [
  { key: "breakfast", label: "☀️ Frühstück" },
  { key: "lunch", label: "🍽️ Mittag" },
  { key: "dinner", label: "🌙 Abend" },
] as const;
// Was über Nacht vom Vortag kommt, sortiert nach ganz vorne
const byStart = (d: string) => { const k = (e: CalItem) => (e.allDay || !e.startTime ? "" : daySpan(e, d).from); return (a: CalItem, b: CalItem) => k(a).localeCompare(k(b)); };
const TIME_ORDER = { morning: 0, day: 1, evening: 2 } as const;

/** Familien-Tafel: alles für heute auf einen Blick. Nur am Wanddisplay. */
export default async function TafelPage() {
  const ctx = await requireCtx();
  if (!ctx.isDisplay || !getBoardSettings().on) redirect("/kalender");
  const now = nowIn(ctx.tz), today = now.date;
  const db = getDb();
  const pets = listPets(ctx.family.id);
  const faces = ctx.people.map((p) => ({ id: p.id, name: p.name, colorKey: p.colorKey, emoji: p.emoji, photoName: p.photoName }));

  // ---- Termine ----
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  const items = [...loadCalItems(ctx, days[0], days[6]), ...allHolidayItems(days[0], days[6], getViewSettings())];
  const on = (d: string) => items.filter((e) => !e.hidden && occursOn(e, d)).sort(byStart(d));
  const todays = on(today), tomorrow = on(days[1]);
  // Die Tage danach: höchstens sechs Zeilen, laufende mehrtägige Termine nur einmal
  const seen = new Set([...todays, ...tomorrow].map((e) => e.key));
  const later = days.slice(2).flatMap((d) => on(d).filter((e) => !seen.has(e.key) && seen.add(e.key)).map((e) => ({ d, e }))).slice(0, 6);
  const who = (e: CalItem) => ctx.people.filter((p) => e.personIds.includes(p.id));
  const nameOf = (id: number | null) => ctx.people.find((p) => p.id === id)?.name;
  const tint = (e: CalItem) => colorVars(who(e)[0]?.colorKey ?? e.colorKey ?? "grey");
  const label = (e: CalItem) => `${e.emoji ? `${e.emoji} ` : ""}${e.title}`;
  // Tageshinweise aus den Terminregeln, bei der Person; ohne Person über den Terminen
  const hints = dayHints(items, today);
  const hintText = (h: (typeof hints)[number]) => [`${h.emoji ? `${h.emoji} ` : ""}${[nameOf(h.personId), h.text].filter(Boolean).join(" ")}`, h.time].filter(Boolean).join(", ");
  const past = (e: CalItem) => !e.allDay && !!e.startTime && daySpan(e, today).to <= now.time;

  // ---- Aufgaben: eine Karte für jeden, der heute etwas hat ----
  const all = db.select().from(chores).where(eq(chores.familyId, ctx.family.id)).all();
  const list = applyAssignees(dueOn(all.filter((c) => c.active), today, today), today, getAbsences(ctx.family.id))
    .sort((a, b) => TIME_ORDER[a.timeOfDay] - TIME_ORDER[b.timeOfDay]);
  const comps = list.length ? db.select().from(choreCompletions).where(and(eq(choreCompletions.date, today), inArray(choreCompletions.choreId, list.map((c) => c.id)))).all() : [];
  const comp = (id: number) => comps.find((x) => x.choreId === id);
  const doses = dosesOn(pets.map((p) => p.id), today);

  const cards = [
    ...ctx.people.map((p) => ({ key: `u${p.id}`, person: p as (typeof faces)[number] | null, name: p.name, colorKey: p.colorKey, tasks: list.filter((c) => c.assigneeId === p.id), doses: [] as typeof doses })),
    { key: "all", person: null, name: "Allgemein", colorKey: "grey", tasks: list.filter((c) => c.assigneeId == null && !forPet(c, pets)), doses: [] as typeof doses },
    { key: "pets", person: null, name: "Tiere", colorKey: "mint", tasks: list.filter((c) => forPet(c, pets)), doses },
  ].map((c) => ({ ...c, hints: c.person ? hints.filter((h) => h.personId === c.person!.id) : [] }))
    .filter((c) => c.tasks.length + c.doses.length + c.hints.length > 0);
  const cols = cards.length <= 3 ? Math.max(cards.length, 1) : cards.length === 4 ? 2 : cards.length <= 6 ? 3 : 4;

  // ---- Essen: heute alle drei Mahlzeiten, dazu morgen in Kurzform ----
  const meals = db.select().from(mealPlan).where(and(eq(mealPlan.familyId, ctx.family.id), inArray(mealPlan.date, [today, days[1]]))).all();
  const recs = new Map(db.select().from(recipes).where(eq(recipes.familyId, ctx.family.id)).all().map((r) => [r.id, r]));
  const symbol = (m: (typeof meals)[number]) => (m.leftover ? "♻️" : dishSymbol(m.title, (m.recipeId ? recs.get(m.recipeId)?.emoji : null) ?? m.emoji));
  const dishes = (date: string, slot: string) => sortDishes(meals.filter((m) => m.date === date && m.slot === slot));
  const mainOf = (d: typeof meals) => d.find((m) => m.course === MAIN_COURSE) ?? d[0];
  const next = SLOTS.map((s) => mainOf(dishes(days[1], s.key))).filter(Boolean);

  return (
    <div className="board">
      <section className="bdays" aria-label="Termine">
        <Link href={`/kalender?v=day&d=${today}`} className="bsec">
          <h2>Heute, {dowLabel(today)} {fmtDM(today)}</h2>
          {hints.filter((h) => h.personId === null).map((h) => <div key={h.text} className="hintline">{hintText(h)}</div>)}
          {todays.length === 0 && <p className="bnone">Keine Termine</p>}
          {todays.map((e) => (
            <div key={e.key} className={`bev${past(e) ? " past" : ""}${e.mark ? " marked" : ""}`} style={{ ...tint(e), ...markVars(e.mark) }}>
              <b>{e.allDay || !e.startTime ? "ganztägig" : startLabel(e, today)}</b>
              <span>{label(e)}</span>
              <i>{who(e).map((p) => <Avatar key={p.id} p={p} size="sm" />)}</i>
            </div>
          ))}
        </Link>
        {tomorrow.length > 0 && (
          <Link href={`/kalender?v=day&d=${days[1]}`} className="bsec">
            <h2>Morgen</h2>
            {dayHints(items, days[1]).map((h) => <div key={`h${h.personId}${h.text}`} className="bline hintline">{hintText(h)}</div>)}
            {tomorrow.map((e) => <div key={e.key} className={`bline${e.mark ? " marked" : ""}`} style={markVars(e.mark)}><b>{e.allDay || !e.startTime ? "ganztägig" : startLabel(e, addDays(today, 1))}</b><span>{label(e)}</span></div>)}
          </Link>
        )}
        {now.time >= "12:00" && <Link href="/abend?preview=1" className="bsec bnight">🌙 Bereit für morgen? <span>›</span></Link>}
        {later.length > 0 && (
          <Link href="/kalender" className="bsec">
            <h2>Die nächsten Tage</h2>
            {later.map(({ d, e }) => <div key={`${d}${e.key}`} className="bline soft"><b>{dowLabel(d)}</b><span>{label(e)}</span></div>)}
          </Link>
        )}
      </section>

      <section className="bcards" aria-label="Aufgaben heute" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {cards.length === 0 && <div className="bcard" style={colorVars("grey")}><p className="bnone">Heute keine Aufgaben 🎉</p></div>}
        {cards.map((card) => {
          const total = card.tasks.length + card.doses.length;
          const done = card.tasks.filter((c) => comp(c.id)).length + card.doses.filter((d) => d.given).length;
          const open = card.tasks.filter((c) => !comp(c.id)), shared = !card.person, finished = card.tasks.filter((c) => comp(c.id));
          return (
            <div className="bcard" key={card.key} data-card={card.name} style={colorVars(card.colorKey)}>
              <div className="bhead">
                {card.person ? <Avatar p={card.person} size="md" /> : <span className="bicon" aria-hidden>{card.key === "pets" ? "🐾" : "🏠"}</span>}
                <span>{card.name}</span>{total > 0 && <small>{done}/{total}</small>}
              </div>
              {total > 0 && <div className="bbar"><u style={{ width: `${(done / total) * 100}%` }} /></div>}
              {card.hints.map((h) => <div key={h.text} className="hintline">{`${h.emoji ? `${h.emoji} ` : ""}${h.text}${h.time ? `, ${h.time}` : ""}`}</div>)}
              <div className="blist">
                {[...open, ...finished].map((c) => {
                  const done = comp(c.id), pet = pets.find((p) => p.id === c.petId)?.name;
                  return (
                    <ChoreCard
                      key={c.id} choreId={c.id} emoji={c.emoji} title={c.title} date={today} disabled={false}
                      sub={[pet && !c.title.includes(pet) ? pet : "", c.overdueSince || c.carriedSince ? "überfällig" : "", c.points ? `+${c.points}` : ""].filter(Boolean).join(" · ")}
                      state={!done ? "open" : done.status === "pending" ? "pending" : "done"}
                      href={c.tripId ? `/listen/packen/${c.tripId}${c.assigneeId ? `?p=u${c.assigneeId}` : ""}` : undefined}
                      ask={shared && c.points > 0 ? { people: faces, points: c.points } : undefined}
                      by={shared && done ? nameOf(done.pointsUserId ?? done.doneBy) : undefined}
                    />
                  );
                })}
                {card.doses.map((d) => <DoseButton key={`${d.medId}${d.time}`} medId={d.medId} slot={d.time} label={`${pets.find((p) => p.id === d.petId)?.name}: ${d.name}${d.dose ? ` · ${d.dose}` : ""}`} sub={d.given ? "Gegeben" : `${d.time} Uhr`} given={d.given} />)}
              </div>
            </div>
          );
        })}
      </section>

      <Link href="/essen" className="bmeals" aria-label="Essen">
        {SLOTS.map((s) => {
          const d = dishes(today, s.key), main = mainOf(d);
          return (
            <div className={`bmeal${main ? "" : " empty"}`} key={s.key} data-slot={s.key}>
              <small>{s.label}</small>
              {main ? <><Sym s={symbol(main)} /><b>{main.title}</b>{d.length > 1 && <em>{d.filter((m) => m !== main).map((m) => m.title).join(", ")}</em>}</> : <em>Noch nichts geplant</em>}
            </div>
          );
        })}
        <div className="bnext">
          <small>Morgen</small>
          {next.length === 0 && <em>Noch nichts geplant</em>}
          {next.map((m) => <div key={m.id}><Sym s={symbol(m)} /><span>{m.title}</span></div>)}
        </div>
      </Link>
    </div>
  );
}
