import { EmptyState } from "@/components/EmptyState";
import { getAiSettings } from "@/lib/ai";
import Link from "next/link";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { timetable } from "@/db/schema";
import { Avatar } from "@/components/Avatar";
import { LessonForm } from "@/components/Forms";
import { ModalButton } from "@/components/Modal";
import { requireCtx } from "@/lib/auth";
import { colorVars } from "@/lib/colors";
import { DAY_SHORT, isoWeekday, nowIn, toMin } from "@/lib/dates";

const DAY_LONG = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];

export default async function StundenplanPage({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const ctx = await requireCtx();
  const q = await searchParams;
  const pupils = ctx.people.filter((p) => p.inSchool); // nur Schulkinder haben einen Stundenplan
  if (pupils.length === 0) redirect("/kalender");
  const all = getDb().select().from(timetable).where(eq(timetable.familyId, ctx.family.id)).all();
  const withPlan = new Set(all.map((l) => l.personId));
  // Person: Auswahl, sonst die Filterperson, sonst die erste Person mit Stundenplan, sonst die angemeldete
  const person =
    pupils.find((p) => p.id === Number(q.p)) ?? pupils.find((p) => p.id === ctx.filterId) ??
    pupils.find((p) => withPlan.has(p.id)) ?? pupils.find((p) => p.id === ctx.user.id) ?? pupils[0];
  const now = nowIn(ctx.tz);
  const today = isoWeekday(now.date), nowMin = toMin(now.time);
  const mine = person ? all.filter((l) => l.personId === person.id) : [];
  const last = Math.max(5, ...mine.map((l) => l.weekday)); // Sa/So nur, wenn dort etwas steht
  const days = Array.from({ length: last }, (_, i) => i + 1);
  const people = pupils.map((p) => ({ id: p.id, name: p.name, colorKey: p.colorKey, emoji: p.emoji, photoName: p.photoName }));

  return (
    <>
      <div className="toolbar">
        {pupils.map((p) => (
          <Link key={p.id} href={`?p=${p.id}`} className={`pill${person?.id === p.id ? " on" : ""}`}>
            <Avatar p={p} size="sm" />&nbsp;{p.name}
          </Link>
        ))}
        <div className="grow" />
        {ctx.canEdit && person && (
          <ModalButton label="+ Stunde" title="Neue Stunde" className="btn primary"><LessonForm people={people} personId={person.id} /></ModalButton>
        )}
      </div>
      {!person ? (
        <EmptyState emoji="🎒" title="Noch kein Schulkind" help="stundenplan" text="Der Stundenplan gehört zu einem Schulkind. Kreuze das im Profil des Kindes an, dann geht es hier weiter.">
          {ctx.canEdit && <Link className="btn primary small" href="/verwaltung?tab=profile">Zu den Profilen</Link>}
        </EmptyState>
      ) : mine.length === 0 ? (
        <EmptyState emoji="📚" title={`Noch kein Stundenplan für ${person.name}`} help="stundenplan"
          text={ctx.canEdit ? "Eine Stunde lässt sich für mehrere Wochentage auf einmal anlegen. Was unter „Mitnehmen“ steht, erscheint morgens als Liste für die Schultasche." : "Ein Elternteil kann die Stunden eintragen. Dann siehst du hier deine Woche."}>
          {ctx.canEdit && <>
            <ModalButton label="Erste Stunde anlegen" title="Neue Stunde" className="btn primary small"><LessonForm people={people} personId={person.id} /></ModalButton>
            {!ctx.isDisplay && getAiSettings().on && <Link className="btn small" href="/erfassen">✨ Vom Foto übernehmen</Link>}
          </>}
        </EmptyState>
      ) : null}
      {person && (
        <div className="cols tt" style={colorVars(person.colorKey)}>
          {days.map((wd) => {
            const list = mine.filter((l) => l.weekday === wd).sort((a, b) => a.startTime.localeCompare(b.startTime));
            return (
              <section className={`col${wd === today ? " ttoday" : ""}`} key={wd} style={colorVars(person.colorKey)}>
                <div className="colhead">
                  <span title={DAY_LONG[wd - 1]}>{DAY_SHORT[wd - 1]}</span>
                  {wd === today && <small>heute</small>}
                  {ctx.canEdit && (
                    <span style={{ marginLeft: "auto" }}>
                      <ModalButton label="+" title={`Neue Stunde, ${DAY_LONG[wd - 1]}`} className="iconbtn"><LessonForm people={people} personId={person.id} weekday={wd} /></ModalButton>
                    </span>
                  )}
                </div>
                {list.length === 0 && <p className="hint">Frei</p>}
                {list.map((l) => {
                  const running = wd === today && nowMin >= toMin(l.startTime) && nowMin < toMin(l.endTime);
                  const body = (
                    <>
                      <span className="em">{l.emoji}</span>
                      <span className="ct">
                        <b>{l.subject}</b>
                        <small>{l.startTime}–{l.endTime}{l.room ? ` · Raum ${l.room}` : ""}</small>
                        {l.note && <small>{l.note}</small>}
                      </span>
                      {running && <span className="tchip">jetzt</span>}
                    </>
                  );
                  return ctx.canEdit ? (
                    <ModalButton key={l.id} label={body} title={l.subject} className={`card lesson${running ? " now" : ""}`}><LessonForm people={people} lesson={l} /></ModalButton>
                  ) : (
                    <div key={l.id} className={`card lesson${running ? " now" : ""}`}>{body}</div>
                  );
                })}
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
