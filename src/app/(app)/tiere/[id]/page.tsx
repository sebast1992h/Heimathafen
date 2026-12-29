import { withHistory } from "@/lib/turns";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { chores, petCosts, petDocs, petMeds, petWeights } from "@/db/schema";
import { Avatar } from "@/components/Avatar";
import { ModalButton } from "@/components/Modal";
import { CostForm, DelBtn, DocForm, DoseButton, FoodButtons, HealthDone, HealthForm, MedForm, PetForm, PetQuick, TemplateForm, WeightForm } from "@/components/PetParts";
import { requireCtx } from "@/lib/auth";
import { colorVars } from "@/lib/colors";
import { addDays, fmtDM, nowIn } from "@/lib/dates";
import { KINDS, ageText, dueText, fmtEuro, fmtKg, foodLeft, parseIds, resolveAssignee, speciesOf } from "@/lib/pet-core";
import { quickItems } from "@/lib/pet-view";
import { dosesOn, getAbsences, getPet, healthOf, logsBetween } from "@/lib/pets";
import { repeatLabel } from "@/lib/rules";

export const dynamic = "force-dynamic";
const TOD: Record<string, string> = { morning: "☀️ Morgens", day: "📋 Tagsüber", evening: "🌙 Abends" };

function WeightChart({ pts }: { pts: { date: string; grams: number }[] }) {
  if (pts.length < 2) return null;
  const W = 320, H = 90, P = 8;
  const gs = pts.map((p) => p.grams), min = Math.min(...gs), max = Math.max(...gs), span = Math.max(max - min, 1);
  const x = (i: number) => P + (i * (W - 2 * P)) / (pts.length - 1), y = (g: number) => H - P - ((g - min) * (H - 2 * P)) / span;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="wchart" role="img" aria-label={`Gewichtsverlauf von ${fmtKg(pts[0].grams)} auf ${fmtKg(pts[pts.length - 1].grams)}`}>
      <polyline fill="none" stroke="var(--strong)" strokeWidth="3" strokeLinejoin="round" points={pts.map((p, i) => `${x(i)},${y(p.grams)}`).join(" ")} />
      {pts.map((p, i) => <circle key={i} cx={x(i)} cy={y(p.grams)} r="3.5" fill="var(--strong)" />)}
    </svg>
  );
}

export default async function TierPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx();
  const pet = getPet(ctx.family.id, Number((await params).id));
  if (!pet) notFound();
  const db = getDb();
  const today = nowIn(ctx.tz).date;
  const sp = speciesOf(pet.species);
  const as = ctx.filterId ?? undefined;
  const people = ctx.people.map((p) => ({ id: p.id, name: p.name, colorKey: p.colorKey, emoji: p.emoji, photoName: p.photoName }));
  const name = (id: number | null) => ctx.people.find((p) => p.id === id)?.name ?? "Jemand";
  const absences = getAbsences(ctx.family.id);

  const myChores = withHistory(db.select().from(chores).where(and(eq(chores.petId, pet.id), eq(chores.active, true))).all());
  const meds = db.select().from(petMeds).where(eq(petMeds.petId, pet.id)).all();
  const doses = dosesOn([pet.id], today);
  const from = addDays(today, -6);
  const logs = logsBetween(pet.id, from, today).reverse();
  const left = foodLeft(pet, today);
  const age = ageText(pet.birthday, today);
  const hhmm = (ms: number) => new Intl.DateTimeFormat("de-DE", { timeZone: ctx.tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(ms));

  const edit = ctx.canEdit;
  const health = edit ? healthOf(pet.id) : [];
  const weights = edit ? db.select().from(petWeights).where(eq(petWeights.petId, pet.id)).orderBy(petWeights.date).all() : [];
  const costs = edit ? db.select().from(petCosts).where(eq(petCosts.petId, pet.id)).orderBy(desc(petCosts.date)).all() : [];
  const docs = edit ? db.select().from(petDocs).where(eq(petDocs.petId, pet.id)).orderBy(desc(petDocs.id)).all() : [];
  const year = today.slice(0, 4);
  const yearSum = costs.filter((c) => c.date.startsWith(year)).reduce((s, c) => s + c.cents, 0);

  return (
    <div className="petpage pscroll" style={colorVars(pet.colorKey)} data-pet={pet.name}>
      <div className="toolbar">
        <Link className="pill round" href="/tiere" aria-label="Zurück zu den Tieren">‹</Link>
        <span className="pill on">{pet.emoji} {pet.name}{!pet.active && !pet.passedOn ? " (archiviert)" : ""}</span>
        <div className="grow" />
        {edit && <Link className="btn" href={`/tiersitter/${pet.id}`} target="_blank">🧳 Tiersitter-Seite</Link>}
        {edit && <ModalButton label="Ändern" title={`${pet.name} bearbeiten`} className="btn"><PetForm pet={pet} today={today} /></ModalButton>}
      </div>

      {pet.passedOn && <p className="bridge" role="note">🌈 {pet.name} ist seit dem {pet.passedOn.slice(8)}.{pet.passedOn.slice(5, 7)}.{pet.passedOn.slice(0, 4)} auf der Regenbogenbrücke. Wir vermissen dich.</p>}
      <section className="petblock">
        <div className="pethead">
          <Avatar p={{ name: pet.name, colorKey: pet.colorKey, emoji: pet.emoji, photoName: pet.photoName }} size="lg" />
          <div>
            <b className="petname">{pet.name}</b>
            <small className="hint">{sp.label}{pet.breed ? `, ${pet.breed}` : ""}{age ? ` · ${age}` : ""}{pet.birthday ? ` · geboren ${pet.birthday.slice(8)}.${pet.birthday.slice(5, 7)}.${pet.birthday.slice(0, 4)}` : ""}</small>
          </div>
        </div>
        <dl className="facts">
          {pet.vetName && <><dt>Tierarzt</dt><dd>{pet.vetName}{pet.vetPhone ? `, ${pet.vetPhone}` : ""}{pet.vetAddress ? `, ${pet.vetAddress}` : ""}</dd></>}
          {edit && pet.chip && <><dt>Chip</dt><dd>{pet.chip}</dd></>}
          {edit && pet.insurance && <><dt>Versicherung</dt><dd>{pet.insurance}</dd></>}
          {edit && pet.notes && <><dt>Notizen</dt><dd>{pet.notes}</dd></>}
        </dl>
      </section>

      {pet.active && (
        <section className="petblock">
          <h2 className="h3">Heute</h2>
          <PetQuick petId={pet.id} items={quickItems(pet, today, ctx.tz, ctx.people)} asUserId={as} people={ctx.people.map((p) => ({ id: p.id, name: p.name, colorKey: p.colorKey, emoji: p.emoji, photoName: p.photoName }))} />
          {doses.length > 0 && <div className="doses" style={{ marginTop: ".6rem" }}>{doses.map((d) => <DoseButton key={`${d.medId}${d.time}`} medId={d.medId} slot={d.time} label={`${d.name}${d.dose ? ` · ${d.dose}` : ""}`} sub={d.given ? `Gegeben${d.byUserId ? ` · ${name(d.byUserId)}` : ""}` : `${d.time} Uhr`} given={d.given} asUserId={as} />)}</div>}
        </section>
      )}

      <section className="petblock">
        <h2 className="h3">Verlauf der letzten 7 Tage</h2>
        {logs.length === 0 ? <p className="hint">Noch keine Einträge.</p> : (
          <div className="loglist">
            {logs.slice(0, 60).map((l) => {
              const med = l.kind === "med" ? meds.find((m) => m.id === l.medId) : null;
              const label = l.kind === "med" ? `💊 ${med?.name ?? "Medikament"}` : `${KINDS[l.kind as keyof typeof KINDS]?.emoji ?? "•"} ${KINDS[l.kind as keyof typeof KINDS]?.label ?? l.kind}`;
              return <div key={l.id} className="logrow"><span>{fmtDM(l.day)} {hhmm(l.at)}</span><b>{label}</b><small>{l.userId ? name(l.userId) : ""}</small></div>;
            })}
          </div>
        )}
      </section>

      <section className="petblock">
        <h2 className="h3">Routinen</h2>
        <div className="list" style={{ padding: 0 }}>
          {myChores.length === 0 && <p className="hint">Noch keine Pflegeaufgaben.{edit ? " Mit der Vorlage legst du die üblichen Aufgaben in einem Schritt an." : ""}</p>}
          {myChores.map((c) => {
            const who = parseIds(c.rotateIds).length ? `abwechselnd ${parseIds(c.rotateIds).map(name).join(", ")} (dran: ${name(resolveAssignee(c, today, absences))})` : c.assigneeId ? name(resolveAssignee(c, today, absences)) : "Allgemein";
            return <div className="row-item" key={c.id}><span>{c.emoji} {c.title}</span><small className="hint">{TOD[c.timeOfDay]}, {repeatLabel(c.days, c.onceDate, null, c)}, {who}{c.points ? `, +${c.points}` : ""}</small></div>;
          })}
          {edit && !pet.passedOn && <div><ModalButton label="Aufgaben aus Vorlage" title={`Aufgaben für ${pet.name}`} className="btn small primary"><TemplateForm pet={pet} people={people} /></ModalButton></div>}
        </div>
      </section>

      <section className="petblock">
        <h2 className="h3">Medikamente</h2>
        <div className="list" style={{ padding: 0 }}>
          {meds.length === 0 && <p className="hint">Keine Medikamente eingetragen.</p>}
          {meds.map((m) => (
            <div className="row-item" key={m.id}>
              <span>💊 {m.name}{m.dose ? ` · ${m.dose}` : ""}</span>
              <small className="hint">{m.times.replace(/,/g, ", ")} Uhr{m.endsOn ? `, bis ${fmtDM(m.endsOn)}` : ""}{m.stock !== null ? `, Vorrat ${m.stock}${m.stock <= 7 ? " (fast leer)" : ""}` : ""}</small>
              {edit && <span style={{ marginLeft: "auto" }}><ModalButton label="Bearbeiten" title={m.name} className="btn small"><MedForm petId={pet.id} med={m} /></ModalButton></span>}
            </div>
          ))}
          {edit && !pet.passedOn && <div><ModalButton label="+ Medikament" title="Neues Medikament" className="btn small"><MedForm petId={pet.id} /></ModalButton></div>}
        </div>
      </section>

      <section className="petblock">
        <h2 className="h3">Futter</h2>
        <p className="hint">{pet.foodItem ?? "Kein Futter eingetragen"}{left !== null ? (left > 0 ? `, reicht noch etwa ${left} ${left === 1 ? "Tag" : "Tage"}` : ", müsste aufgebraucht sein") : ""}</p>
        <FoodButtons petId={pet.id} />
      </section>

      {edit ? (
        <>
          <section className="petblock">
            <h2 className="h3">Gesundheit</h2>
            <div className="list" style={{ padding: 0 }}>
              {health.length === 0 && <p className="hint">Noch nichts eingetragen. Impfung, Entwurmung, Zeckenschutz und mehr erinnern dich rechtzeitig.</p>}
              {health.map((h) => (
                <div className="row-item" key={h.id}>
                  <span>🩺 {h.title}</span>
                  <small className="hint">{h.dueOn ? dueText(h.dueOn, today) : "ohne Termin"}{h.lastOn ? `, zuletzt ${fmtDM(h.lastOn)}${h.lastOn.slice(0, 4)}` : ""}{h.everyDays ? `, alle ${h.everyDays} Tage` : ""}</small>
                  <span style={{ marginLeft: "auto", display: "flex", gap: ".4rem" }}>
                    <HealthDone id={h.id} />
                    <ModalButton label="Bearbeiten" title={h.title} className="btn small"><HealthForm petId={pet.id} item={h} /></ModalButton>
                  </span>
                </div>
              ))}
              <div><ModalButton label="+ Gesundheitsaufgabe" title="Neue Gesundheitsaufgabe" className="btn small"><HealthForm petId={pet.id} /></ModalButton></div>
            </div>
          </section>

          <section className="petblock">
            <h2 className="h3">Gewicht</h2>
            <WeightChart pts={weights} />
            <div className="list" style={{ padding: 0 }}>
              {[...weights].reverse().slice(0, 8).map((w) => <div className="row-item" key={w.id}><span>{fmtKg(w.grams)}</span><small className="hint">{fmtDM(w.date)}{w.date.slice(0, 4)}</small><span style={{ marginLeft: "auto" }}><DelBtn kind="weight" id={w.id} /></span></div>)}
              <div><ModalButton label="+ Gewicht eintragen" title="Gewicht" className="btn small"><WeightForm petId={pet.id} today={today} /></ModalButton></div>
            </div>
          </section>

          <section className="petblock">
            <h2 className="h3">Kosten</h2>
            <p className="hint">{year}: <b>{fmtEuro(yearSum)}</b></p>
            <div className="list" style={{ padding: 0 }}>
              {costs.slice(0, 12).map((c) => <div className="row-item" key={c.id}><span>{fmtEuro(c.cents)} · {c.category}</span><small className="hint">{fmtDM(c.date)}{c.date.slice(0, 4)}{c.note ? ` · ${c.note}` : ""}</small><span style={{ marginLeft: "auto" }}><DelBtn kind="cost" id={c.id} /></span></div>)}
              <div><ModalButton label="+ Kosten eintragen" title="Kosten" className="btn small"><CostForm petId={pet.id} today={today} /></ModalButton></div>
            </div>
          </section>

          <section className="petblock">
            <h2 className="h3">Dokumente</h2>
            <div className="list" style={{ padding: 0 }}>
              {docs.map((d) => <div className="row-item" key={d.id}><a href={`/api/petdoc/${d.id}`} target="_blank" rel="noreferrer">📎 {d.title}</a><small className="hint">{d.mime === "application/pdf" ? "PDF" : "Foto"}</small><span style={{ marginLeft: "auto" }}><DelBtn kind="doc" id={d.id} /></span></div>)}
              <div><ModalButton label="+ Dokument" title="Dokument hochladen" className="btn small"><DocForm petId={pet.id} /></ModalButton></div>
            </div>
          </section>
        </>
      ) : (
        <p className="hint" style={{ padding: "0 1.5rem" }}>Gesundheit, Gewicht, Kosten und Dokumente sehen nur Eltern nach dem Entsperren.</p>
      )}
    </div>
  );
}
