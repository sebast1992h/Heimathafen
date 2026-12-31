import Link from "next/link";
import { redirect } from "next/navigation";
import { acceptCareSame, reopenCareView } from "@/app/care-actions";
import { ActionButton } from "@/components/ActionForm";
import { Avatar } from "@/components/Avatar";
import { CareAreaForm, CareCompare, CareEstimate, CareRoundForm, CareWorkForm } from "@/components/CareParts";
import { EmptyState } from "@/components/EmptyState";
import { ModalButton } from "@/components/Modal";
import type { CareArea } from "@/db/schema";
import { requireCtx } from "@/lib/auth";
import { careState, mayCare, type CarePerson } from "@/lib/care";
import { about, CARE, differences, doing, EMPTY, halfText, idsOf, suggestion, TEMPLATES, think, weekOf } from "@/lib/care-core";
import { colorVars } from "@/lib/colors";
import { listPets } from "@/lib/pets";

export const dynamic = "force-dynamic";

const face = (p: { id: number; name: string; colorKey: string; emoji: string | null; photoName: string | null }) => ({ id: p.id, name: p.name, colorKey: p.colorKey, emoji: p.emoji, photoName: p.photoName });
const brief = (a: CareArea) => ({ id: a.id, key: a.key, title: a.title, emoji: a.emoji });

function WeekPicture({ areas, people, meId }: { areas: CareArea[]; people: CarePerson[]; meId: number }) {
  const load = weekOf(areas, people), max = Math.max(1, ...load.map((l) => l.total)), ids = people.map((p) => p.id);
  return (
    <section className="careweek">
      <h2>Eure typische Woche</h2>
      <p className="hint">Geschätzt, nicht gemessen. Gemeinsames zählt zu gleichen Teilen.</p>
      {people.map((p) => {
        const l = load.find((x) => x.id === p.id)!, mind = areas.filter((a) => idsOf(a.thinkWho, ids).includes(p.id));
        const parts = [["work", "💼 Erwerbsarbeit", l.work ?? 0], ["do", "✋ Machen", l.do], ["think", "💭 Denken", l.think]] as const;
        return (
          <article key={p.id} style={colorVars(p.colorKey)}>
            <h3><Avatar p={face(p)} size="sm" />{p.name} <span>{about(l.total)}</span></h3>
            <div className="carestack" aria-hidden>{parts.map(([k, , m]) => m > 0 && <i key={k} className={k} style={{ width: `${(m / max) * 100}%` }} />)}</div>
            <ul className="carelegend">
              {parts.map(([k, label, m]) => <li key={k}><i className={k} aria-hidden />{label}: <b>{k === "work" && l.work === null ? "keine Angabe" : about(m)}</b></li>)}
            </ul>
            {mind.length > 0 && <p className="caremind">Daran denkt {p.name}: {mind.map((a) => `${a.emoji ?? ""} ${a.title}`.trim()).join(" · ")}</p>}
            {(p.id === meId || !p.email) && <ModalButton label="Erwerbsarbeit ändern" title={`Erwerbsarbeit: ${p.name}`} className="btn small"><CareWorkForm person={face(p)} workMin={p.workMin} /></ModalButton>}
          </article>
        );
      })}
    </section>
  );
}

export default async function AlltagPage() {
  const ctx = await requireCtx();
  if (!mayCare(ctx)) redirect("/aufgaben");
  const s = careState(ctx), me = s.people.find((p) => p.id === ctx.user.id), people = s.people.map(face);
  const hasPets = listPets(ctx.family.id).length > 0, used = new Set(s.areas.map((a) => a.key));
  const templates = TEMPLATES.filter((t) => !used.has(t.key) && (t.key !== "tiere" || hasPets));
  const adults = ctx.people.filter((p) => p.role !== "child").map(face);
  const round = <CareRoundForm templates={templates} areas={s.areas.map(brief)} adults={adults} meId={ctx.user.id} again={s.people.length > 0} />;
  const bar = (
    <div className="toolbar">
      <Link className="pill round" href="/aufgaben" aria-label="Zurück zu den Aufgaben">‹</Link>
      <span className="pill on">{CARE.emoji} {CARE.name}</span>
      <div className="grow" />
      {me && s.revealed && <ModalButton label="+ Bereich" title="Bereich ergänzen" className="btn"><CareAreaForm people={people} /></ModalButton>}
      {me && <ModalButton label="Neue Runde" title="Neue Runde" className="btn">{round}</ModalButton>}
    </div>
  );

  let body;
  if (!s.people.length) body = (
    <EmptyState emoji={CARE.emoji} title="Wer denkt woran, wer macht was?" help="alltag" text="Vieles, was eine Familie am Laufen hält, sieht niemand. Schätzt es jeder für sich ein und deckt es dann gemeinsam auf. Es geht ums Sehen und Wertschätzen, nicht ums Aufrechnen.">
      <ModalButton label="Bereiche wählen" title="Bereiche wählen" className="btn primary">{round}</ModalButton>
    </EmptyState>
  );
  else if (!me) body = <EmptyState emoji={CARE.emoji} title="Diese Runde läuft ohne dich" text="Wer mitmachen möchte, wird beim Start einer neuen Runde ausgewählt." />;
  else if (!s.revealed && !me.ready) body = <CareEstimate key={s.areas.map((a) => a.id).join()} areas={s.areas.map(brief)} mine={s.mine} people={people} meId={me.id} workMin={me.workMin} />;
  else if (!s.revealed) {
    const before = s.areas.filter((a) => a.thinkWho || a.doWho);
    body = (
      <>
        <EmptyState emoji="🤫" title="Deine Einschätzung ist fertig" text={`Aufgedeckt wird, sobald auch ${s.people.filter((p) => !p.ready && p.email).map((p) => p.name).join(" und ")} fertig ist. Bis dahin bleibt alles verdeckt.`}>
          <ActionButton action={reopenCareView} className="btn small">Noch einmal ändern</ActionButton>
        </EmptyState>
        {before.length > 0 && <><h3 className="sect">Stand der letzten Runde</h3><WeekPicture areas={before} people={s.people} meId={me.id} /></>}
      </>
    );
  } else {
    const info = s.areas.map((a) => { const views = s.views.filter((v) => v.areaId === a.id); return { a, views, d: differences(views), same: suggestion(views) }; });
    const open = info.filter((x) => x.a.agreedAt === null), differ = open.filter((x) => !x.same), same = open.filter((x) => x.same), agreed = info.filter((x) => x.a.agreedAt !== null);
    const edit = (x: (typeof info)[number], label: string, cls: string) => {
      const { thinkWho, thinkMin, doWho, doMin } = x.a;
      return <ModalButton label={label} title={`${x.a.emoji ?? ""} ${x.a.title}`.trim()} className={cls}><CareAreaForm area={brief(x.a)} start={x.a.agreedAt !== null ? { thinkWho, thinkMin, doWho, doMin } : x.same ?? EMPTY} views={x.a.agreedAt === null ? x.views : []} people={people} /></ModalButton>;
    };
    body = (
      <>
        {differ.length > 0 && (
          <section className="carelist">
            <h2>Das seht ihr verschieden</h2>
            <p className="hint">Hier steckt oft die Arbeit, die niemand bemerkt. Erzählt euch, was dazugehört, und haltet dann einen gemeinsamen Stand fest.</p>
            {differ.map((x) => (
              <article key={x.a.id}>
                <h3>{x.a.emoji} {x.a.title} {x.d.think && <span className="tchip">Denken</span>} {x.d.do && <span className="tchip">Machen</span>}</h3>
                <CareCompare views={x.views} people={people} />
                {edit(x, "Einigen", "btn primary small")}
              </article>
            ))}
          </section>
        )}
        {same.length > 0 && (
          <section className="carelist">
            <h2>Hier seid ihr euch einig</h2>
            <p className="hint">Bei der Zeit wird die Mitte eurer Schätzungen vorgeschlagen.</p>
            {same.map((x) => <div className="carerow" key={x.a.id}><b>{x.a.emoji} {x.a.title}</b><span>💭 {halfText(think(x.same!), people)}</span><span>✋ {halfText(doing(x.same!), people)}</span>{edit(x, "Ändern", "btn small")}</div>)}
            <ActionButton action={acceptCareSame} className="btn primary">Alle übernehmen</ActionButton>
          </section>
        )}
        {agreed.length > 0 && <WeekPicture areas={agreed.map((x) => x.a)} people={s.people} meId={me.id} />}
        {agreed.length > 0 && open.length > 0 && <p className="hint pagehint">Offene Bereiche fehlen noch im Wochenbild.</p>}
        {agreed.length > 0 && (
          <section className="carelist">
            <h2>Eure Bereiche</h2>
            {agreed.map((x) => <div className="carerow" key={x.a.id}><b>{x.a.emoji} {x.a.title}</b><span>💭 {halfText(think(x.a), people)}</span><span>✋ {halfText(doing(x.a), people)}</span>{edit(x, "Ändern", "btn small")}</div>)}
          </section>
        )}
        {s.areas.length === 0 && <EmptyState emoji={CARE.emoji} title="Keine Bereiche mehr" text="Ergänzt oben einen Bereich oder startet eine neue Runde." />}
      </>
    );
  }
  return <div className="pscroll">{bar}<div className="care">{body}</div></div>;
}
