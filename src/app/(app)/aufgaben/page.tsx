import { CARE } from "@/lib/care-core";
import { EmptyState } from "@/components/EmptyState";
import { ChoreForm } from "@/components/ChoreForm";
import { wasRejected } from "@/lib/chore-done";
import Link from "next/link";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { choreCompletions, choreSkips, chores } from "@/db/schema";
import { ActionButton } from "@/components/ActionForm";
import { Avatar } from "@/components/Avatar";
import { ChoreCard, type SkipInfo } from "@/components/ChoreCard";
import { More } from "@/components/Compact";
import { MobileChores } from "@/components/MobileChores";
import { ModalButton } from "@/components/Modal";
import { approveAll, approveCompletion, rejectCompletion, unskipChore } from "@/app/actions";
import { requireCtx } from "@/lib/auth";
import { colorVars } from "@/lib/colors";
import { addDays, dowLabel, fmtDM, isDate, nowIn } from "@/lib/dates";
import { balances } from "@/lib/queries";
import { isRhythm, nextDates, repeatLabel } from "@/lib/rules";
import { dueOn } from "@/lib/due";
import { withHistory } from "@/lib/turns";
import { dayLoad, fmtMinutes } from "@/lib/backlog";
import { applyAssignees, forPet, resolveAssignee, slotOfTime } from "@/lib/pet-core";
import { dosesOn, getAbsences, listPets } from "@/lib/pets";
import { DoseButton } from "@/components/PetParts";

const SECTIONS = [
  { key: "morning", label: "☀️ Morgens" },
  { key: "day", label: "📋 Tagsüber" },
  { key: "evening", label: "🌙 Abends" },
] as const;

export default async function AufgabenPage({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const ctx = await requireCtx();
  const { d } = await searchParams;
  const today = nowIn(ctx.tz).date;
  const date = isDate(d) ? d : today;
  const db = getDb();
  const all = db.select().from(chores).where(eq(chores.familyId, ctx.family.id)).all();
  const pets = listPets(ctx.family.id, true);
  const list = applyAssignees(dueOn(all.filter((c) => c.active), date, today), date, getAbsences(ctx.family.id));
  const comps = list.length
    ? db.select().from(choreCompletions).where(and(eq(choreCompletions.date, date), inArray(choreCompletions.choreId, list.map((c) => c.id)))).all()
    : [];
  const choreIds = all.map((c) => c.id);
  const pending = choreIds.length
    ? db.select().from(choreCompletions).where(and(eq(choreCompletions.status, "pending"), inArray(choreCompletions.choreId, choreIds))).all()
    : [];
  const bal = balances();
  const nameOf = (id: number | null) => ctx.people.find((p) => p.id === id)?.name;

  const columns = [
    { id: null as number | null, name: "Allgemein", colorKey: "grey", emoji: null as string | null },
    ...ctx.people.map((p) => ({ id: p.id as number | null, name: p.name, colorKey: p.colorKey, emoji: p.emoji, photoName: p.photoName })),
  ].filter((c) => ctx.filterId === null || c.id === null || c.id === ctx.filterId);

  // Handy: eine Person (gewählt oder die angemeldete) mit ihren und den allgemeinen Aufgaben
  const mp = ctx.people.find((p) => p.id === (ctx.filterId ?? ctx.user.id)) ?? ctx.people[0];
  const byMe = (id: number) => { const c = comps.find((x) => x.choreId === id); return !!c && !!mp && (c.doneBy === mp.id || c.pointsUserId === mp.id); };
  const stateOf = (id: number) => { const c = comps.find((x) => x.choreId === id); return !c ? "open" : c.status === "pending" ? "pending" : "done"; };

  const packHref = (c: { tripId: number | null; assigneeId: number | null }) => (c.tripId ? `/listen/packen/${c.tripId}${c.assigneeId ? `?p=u${c.assigneeId}` : ""}` : undefined);
  const subOf = (c: (typeof list)[number]) =>
    `${stateOf(c.id) === "open" && wasRejected(c.id, date) ? "↩ Bitte noch einmal ansehen · " : ""}${c.petId && !c.title.includes(pets.find((p) => p.id === c.petId)?.name ?? "\u0000") ? `${pets.find((p) => p.id === c.petId)?.name ?? "Tier"} · ` : ""}${repeatLabel(c.days, c.onceDate, stateOf(c.id) === "open" ? c.overdueSince ?? c.carriedSince : null, c)}${c.points ? ` · +${c.points}` : ""}${c.estimateMinutes ? ` · ⏱\u00a0${fmtMinutes(c.estimateMinutes).replace(/ /g, "\u00a0")}` : ""}`;
  const rawOf = (id: number) => all.find((c) => c.id === id); // in „list“ steht bei Tieren schon die Vertretung, bearbeitet wird das Original
  // Tieraufgaben ohne Person stehen beim Tier statt unter „Allgemein“
  const activePets = pets.filter((p) => p.active);
  const petLabel = (id: number | null) => { const p = activePets.find((x) => x.id === id); return p ? `${p.emoji ?? "🐾"} ${p.name}` : ""; };
  // Auslassen gibt es nur für heute und nur, solange die Aufgabe offen ist
  const skipOf = (c: (typeof list)[number]): SkipInfo | undefined => {
    if (date !== today || c.tripId || stateOf(c.id) !== "open") return undefined;
    const name = nameOf(c.assigneeId);
    return name ? { once: !!c.onceDate, person: { name, open: list.filter((x) => x.assigneeId === c.assigneeId && !x.tripId && stateOf(x.id) === "open").length } } : { once: !!c.onceDate };
  };
  const mobileItems = mp
    ? list.filter((c) => c.assigneeId === mp.id || c.assigneeId == null)
        .sort((a, b) => Number(b.assigneeId === mp.id) - Number(a.assigneeId === mp.id))
        .map((c) => ({
          id: c.id, title: c.title, emoji: c.emoji, timeOfDay: c.timeOfDay, own: c.assigneeId === mp.id, pet: forPet(c, activePets) ? petLabel(c.petId) : undefined,
          sub: subOf(c), state: stateOf(c.id) as "open" | "pending" | "done", byMe: byMe(c.id), href: packHref(c), chore: ctx.canEdit ? rawOf(c.id) : undefined, skip: ctx.canEdit ? skipOf(c) : undefined,
        }))
    : [];

  // Medikamentengaben der Tiere: keine Aufgaben, aber derselbe Abhak-Knopf wie bei den Tieren
  const doses = dosesOn(pets.filter((p) => p.active).map((p) => p.id), date);
  const petColumns = activePets.filter((p) => doses.some((d) => d.petId === p.id) || list.some((c) => c.petId === p.id && forPet(c, activePets)));
  const doseSub = (d: (typeof doses)[number]) => (d.given ? `Gegeben${d.byUserId ? ` · ${nameOf(d.byUserId) ?? ""}` : ""}` : `${d.time} Uhr`);
  const doseName = (d: (typeof doses)[number]) => `${d.name}${d.dose ? ` · ${d.dose}` : ""}`;
  const mobileDoses = doses.map((d) => ({
    medId: d.medId, time: d.time, timeOfDay: slotOfTime(d.time), given: d.given, sub: doseSub(d), pet: petLabel(d.petId),
    label: doseName(d),
  }));

  const load = dayLoad(list.filter((c) => !forPet(c, activePets)), date);

  // Demnächst: Termine größerer Abstände in den nächsten 14 Tagen (sonst sieht man sie erst am Tag selbst)
  const absences = getAbsences(ctx.family.id);
  const upcoming = date !== today ? [] : withHistory(all.filter((c) => c.active && !c.onceDate && !c.backlog && isRhythm(c) && !(c.repeatUnit === "day" && c.repeatEvery < 7))) // kurze Abstände würden hier immer stehen
    .flatMap((c) => nextDates(c, addDays(today, 1), 1, 14).map((d) => ({ c, d, who: resolveAssignee(c, d, absences) })))
    .filter((u) => ctx.filterId === null || u.who === null || u.who === ctx.filterId)
    .sort((a, b) => a.d.localeCompare(b.d) || a.c.title.localeCompare(b.c.title, "de"));
  const backlogCount = ctx.canEdit ? all.filter((c) => c.active && c.backlog).length : 0;

  // Am Handy liegt die Liste im Bildlauf der Aufgaben, am großen Bildschirm unter den Spalten
  const soon = (kind: "desk" | "mob") => upcoming.length > 0 && (
    <section className={`upcoming ${kind}`} aria-label="Demnächst">
      <h2>Demnächst <small>nächste 14 Tage</small></h2>
      <ul>
        {upcoming.map(({ c, d, who }) => (
          <li key={c.id}><b>{dowLabel(d)} {fmtDM(d)}</b><span>{c.emoji} {c.title}</span><small>{nameOf(who) ?? "Allgemein"}</small></li>
        ))}
      </ul>
    </section>
  );

  // Ausgelassen: unter den Aufgaben, damit niemand rätselt, wo sie geblieben sind. Eltern holen sie von dort zurück.
  const skipIds = new Set(db.select({ id: choreSkips.choreId }).from(choreSkips).where(eq(choreSkips.date, date)).all().map((s) => s.id));
  const skipped = applyAssignees(withHistory(all.filter((c) => c.active && skipIds.has(c.id) && !comps.some((x) => x.choreId === c.id))), date, absences);
  const left = (kind: "desk" | "mob") => {
    const only = kind === "mob" ? mp?.id ?? null : ctx.filterId;
    const rows = skipped.filter((c) => only === null || c.assigneeId === null || c.assigneeId === only);
    return rows.length > 0 && (
      <section className={`upcoming skipped ${kind}`} aria-label="Ausgelassen">
        <h2>{date === today ? "Heute ausgelassen" : "Ausgelassen"}</h2>
        <ul>
          {rows.map((c) => (
            <li key={c.id}><span>{c.emoji} {c.title}</span><small>{nameOf(c.assigneeId) ?? (petLabel(c.petId) || "Allgemein")}</small>
              {ctx.canEdit && date === today && <ActionButton action={unskipChore.bind(null, c.id)} className="btn small">Zurückholen</ActionButton>}
            </li>
          ))}
        </ul>
      </section>
    );
  };

  const faces = ctx.people.map((p) => ({ id: p.id, name: p.name, colorKey: p.colorKey, emoji: p.emoji, photoName: p.photoName })); // nur, was der Browser braucht
  const none = !all.some((c) => c.active) && doses.length === 0; // ganz am Anfang: noch nie etwas angelegt
  const label = date === today ? "Heute" : `${dowLabel(date)}, ${fmtDM(date)}`;
  const link = (n: number) => `?d=${addDays(date, n)}`;

  // Eine Karte in den Spalten; „shared“: ohne feste Person, beim Abhaken wird gefragt, wer es war
  const card = (c: (typeof list)[number], shared: boolean) => {
    const comp = comps.find((x) => x.choreId === c.id);
    return (
      <ChoreCard
        key={c.id} choreId={c.id} emoji={c.emoji} title={c.title} date={date}
        sub={subOf(c)}
        state={!comp ? "open" : comp.status === "pending" ? "pending" : "done"}
        disabled={date !== today && !ctx.canEdit} href={packHref(c)}
        edit={ctx.canEdit ? { chore: rawOf(c.id)!, people: faces, today, skip: skipOf(c) } : undefined}
        ask={shared && c.points > 0 ? { people: faces, points: c.points } : undefined}
        by={shared && comp ? nameOf(comp.pointsUserId ?? comp.doneBy) : undefined}
      />
    );
  };

  return (
    <>
      <div className="toolbar">
        <Link className="pill round" href={link(-1)} aria-label="Vorheriger Tag">‹</Link>
        <span className="pill on">{label}</span>
        <Link className="pill round" href={link(1)} aria-label="Nächster Tag">›</Link>
        {date !== today && <Link className="pill round" href="?">Heute</Link>}
        <div className="grow" />
        <More badge={pending.length}>
        {date === today && <Link className="btn" href="/abend?preview=1">🌙 Bereit für morgen?</Link>}
        {ctx.canEdit && !ctx.isDisplay && <Link className="btn" href="/alltag">{CARE.emoji} {CARE.name}</Link>}
        {ctx.canEdit && <Link className="btn" href="/aufgaben/expeditionen">🧭 Expeditionen</Link>}
        {ctx.canEdit && <Link className="btn" href="/aufgaben/backlog">Backlog{backlogCount ? ` (${backlogCount})` : ""}</Link>}
        <ModalButton label={`Freigaben${pending.length ? ` (${pending.length})` : ""}`} title="Zur Freigabe" className={`btn${pending.length ? " primary" : ""}`}>
          {pending.length === 0 && <p className="lead">Nichts offen.</p>}
          {!ctx.canEdit && pending.length > 0 && <p className="lead">Zum Freigeben bitte erst entsperren: oben auf das Schloss 🔒 tippen.</p>}
          {ctx.canEdit && pending.length > 1 && <p><ActionButton action={approveAll} className="btn primary" keepOpen>Alle {pending.length} freigeben</ActionButton></p>}
          <div className="list" style={{ padding: 0 }}>
            {pending.map((p) => {
              const c = all.find((x) => x.id === p.choreId)!;
              return (
                <div className="row-item" key={p.id}>
                  <span>{c.emoji} {c.title}</span>
                  <small className="hint">{nameOf(p.pointsUserId ?? p.doneBy) ?? "Allgemein"}, {fmtDM(p.date)}{p.points ? `, +${p.points}` : ""}</small>
                  {ctx.canEdit && (
                    <span style={{ marginLeft: "auto", display: "flex", gap: ".4rem" }}>
                      <ActionButton action={approveCompletion.bind(null, p.id)} className="btn primary small" keepOpen>Freigeben</ActionButton>
                      <ActionButton action={rejectCompletion.bind(null, p.id)} className="btn small" keepOpen>Ablehnen</ActionButton>
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </ModalButton>
        </More>
      </div>
      {mp && !none && (
        <MobileChores
          key={`${mp.id}-${date}`} person={{ id: mp.id, name: mp.name, colorKey: mp.colorKey, emoji: mp.emoji, photoName: mp.photoName }}
          newChore={{ mode: ctx.canEdit ? "edit" : ctx.user.role !== "child" ? "unlock" : "denied", today, people: faces }}
          balance={bal[mp.id] ?? 0} minutes={load[mp.id] ?? 0} items={mobileItems} date={date} disabled={date !== today && !ctx.canEdit}
          hour={date === today ? Number(nowIn(ctx.tz).time.slice(0, 2)) : 12}
          doses={mobileDoses} dosesLocked={date !== today} doseAs={ctx.filterId ?? undefined}
        >
          {left("mob")}
          {soon("mob")}
        </MobileChores>
      )}
      {none && (
        <EmptyState emoji="✅" title="Noch keine Aufgaben" help="aufgabe"
          text={ctx.canEdit ? "Was wiederholt sich bei euch, und wer macht es? Fang mit einer Sache an, zum Beispiel Tisch decken oder Zähne putzen. Für Erledigtes gibt es Punkte." : "Hier stehen bald deine Aufgaben. Ein Elternteil legt sie an."}>
          {ctx.canEdit && <ModalButton label="Erste Aufgabe anlegen" title="Neue Aufgabe" className="btn primary small"><ChoreForm people={faces} today={today} /></ModalButton>}
        </EmptyState>
      )}
      {none ? null : list.length === 0 && doses.length === 0 ? (
        <p className="empty desk">Für diesen Tag gibt es keine Aufgaben. Mit dem Plus legst du eine an.</p>
      ) : (
        <div className="cols desk">
          {columns.map((col) => {
            const mine = list.filter((c) => (c.assigneeId ?? null) === col.id && !forPet(c, activePets));
            const done = mine.filter((c) => comps.some((x) => x.choreId === c.id)).length;
            return (
              <section className="col" key={col.id ?? "all"} style={colorVars(col.colorKey)}>
                <div className="colhead">
                  {col.id !== null && <Avatar p={col} size="md" />}
                  <span>{col.name}</span>
                  {mine.length > 0 && <small>{done}/{mine.length}</small>}
                  {load[col.id ?? 0] > 0 && <small className="tchip" title="Geschätzte Zeit an diesem Tag">⏱ {fmtMinutes(load[col.id ?? 0])}</small>}
                  {col.id !== null && <span className="coins"><i className="coin" />{bal[col.id] ?? 0}</span>}
                </div>
                {SECTIONS.map((s) => {
                  const items = mine.filter((c) => c.timeOfDay === s.key);
                  if (!items.length) return null;
                  return (
                    <div key={s.key} style={{ display: "grid", gap: ".5rem" }}>
                      <div className="sect">{s.label}</div>
                      {items.map((c) => card(c, col.id === null))}
                    </div>
                  );
                })}
                {mine.length === 0 && <p className="hint">Keine Aufgaben</p>}
              </section>
            );
          })}
          {petColumns.map((pet) => {
            const mine = list.filter((c) => c.petId === pet.id && forPet(c, activePets));
            const given = doses.filter((d) => d.petId === pet.id);
            const done = mine.filter((c) => comps.some((x) => x.choreId === c.id)).length + given.filter((d) => d.given).length;
            const minutes = Object.values(dayLoad(mine, date))[0] ?? 0;
            return (
              <section className="col" key={`pet${pet.id}`} style={colorVars(pet.colorKey)} data-pet-col={pet.name}>
                <div className="colhead">
                  <Avatar p={{ name: pet.name, colorKey: pet.colorKey, emoji: pet.emoji, photoName: pet.photoName }} size="md" />
                  <span>{pet.name}</span>
                  <small>{done}/{mine.length + given.length}</small>
                  {minutes > 0 && <small className="tchip" title="Geschätzte Zeit an diesem Tag">⏱ {fmtMinutes(minutes)}</small>}
                </div>
                {SECTIONS.map((s) => {
                  const items = mine.filter((c) => c.timeOfDay === s.key), meds = given.filter((d) => slotOfTime(d.time) === s.key);
                  if (!items.length && !meds.length) return null;
                  return (
                    <div key={s.key} style={{ display: "grid", gap: ".5rem" }}>
                      <div className="sect">{s.label}</div>
                      {items.map((c) => card(c, true))}
                      {meds.map((d) => <DoseButton key={`${d.medId}${d.time}`} medId={d.medId} slot={d.time} label={doseName(d)} sub={doseSub(d)} given={d.given} disabled={date !== today} asUserId={ctx.filterId ?? undefined} />)}
                    </div>
                  );
                })}
              </section>
            );
          })}
        </div>
      )}
      {left("desk")}
      {soon("desk")}
    </>
  );
}
