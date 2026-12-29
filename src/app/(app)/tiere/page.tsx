import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { ModalButton } from "@/components/Modal";
import { AbsenceForm, DelBtn, DoseButton, FoodButtons, PetForm, PetQuick } from "@/components/PetParts";
import { requireCtx } from "@/lib/auth";
import { colorVars } from "@/lib/colors";
import { loadCalItems } from "@/lib/calendar-items";
import { addDays, fmtDM, nowIn } from "@/lib/dates";
import { ageText, dueText, foodLeft, speciesOf } from "@/lib/pet-core";
import { quickItems } from "@/lib/pet-view";
import { dosesOn, getAbsences, healthOf, listPets } from "@/lib/pets";
import { occursOn } from "@/lib/rules";

export const dynamic = "force-dynamic";

export default async function TierePage() {
  const ctx = await requireCtx();
  const now = nowIn(ctx.tz), today = now.date;
  const all = listPets(ctx.family.id, true);
  const pets = all.filter((p) => p.active), archived = all.filter((p) => !p.active && !p.passedOn), bridge = all.filter((p) => !p.active && p.passedOn);
  const doses = dosesOn(pets.map((p) => p.id), today);
  const upcoming = pets.length ? loadCalItems(ctx, today, addDays(today, 30)).filter((e) => e.petId) : [];
  const absences = getAbsences(ctx.family.id).filter((a) => a.toDate >= today).sort((a, b) => a.fromDate.localeCompare(b.fromDate));
  const name = (id: number | null) => ctx.people.find((p) => p.id === id)?.name ?? "?";
  const as = ctx.filterId ?? undefined;
  const people = ctx.people.map((p) => ({ id: p.id, name: p.name, colorKey: p.colorKey, emoji: p.emoji, photoName: p.photoName }));

  return (
    <div className="pscroll">
      <div className="toolbar">
        <span className="pill on">🐾 Tiere</span>
        <div className="grow" />
        {ctx.canEdit && <ModalButton label="+ Tier anlegen" title="Neues Tier" className="btn primary"><PetForm today={today} /></ModalButton>}
      </div>
      {pets.length === 0 ? (
        <p className="empty">Noch kein Haustier angelegt.{ctx.canEdit ? " Mit „Tier anlegen“ geht es los." : " Zum Anlegen bitte oben rechts entsperren."}</p>
      ) : (
        <div className="petgrid">
          {pets.map((p) => {
            const my = doses.filter((d) => d.petId === p.id);
            const next = upcoming.filter((e) => e.petId === p.id).flatMap((e) => {
              for (let i = 0; i <= 30; i++) { const d = addDays(today, i); if (occursOn(e, d)) return [{ e, d }]; }
              return [];
            }).sort((a, b) => a.d.localeCompare(b.d)).slice(0, 3);
            const left = foodLeft(p, today);
            const due = ctx.canEdit ? healthOf(p.id).filter((h) => h.dueOn).sort((a, b) => a.dueOn!.localeCompare(b.dueOn!)).slice(0, 2) : [];
            const age = ageText(p.birthday, today);
            return (
              <section className="petcard" key={p.id} style={colorVars(p.colorKey)} data-pet={p.name}>
                <div className="pethead">
                  <Avatar p={{ name: p.name, colorKey: p.colorKey, emoji: p.emoji, photoName: p.photoName }} size="lg" />
                  <div>
                    <Link href={`/tiere/${p.id}`} className="petname">{p.name}</Link>
                    <small className="hint">{speciesOf(p.species).label}{p.breed ? `, ${p.breed}` : ""}{age ? ` · ${age}` : ""}</small>
                  </div>
                  <Link href={`/tiere/${p.id}`} className="btn small" style={{ marginLeft: "auto" }}>Details</Link>
                </div>
                <PetQuick petId={p.id} items={quickItems(p, today, ctx.tz, ctx.people)} asUserId={as} people={ctx.people.map((p) => ({ id: p.id, name: p.name, colorKey: p.colorKey, emoji: p.emoji, photoName: p.photoName }))} />
                {my.length > 0 && (
                  <div className="petsec"><div className="sect">💊 Medikamente heute</div>
                    <div className="doses">{my.map((d) => <DoseButton key={`${d.medId}${d.time}`} medId={d.medId} slot={d.time} label={`${d.name}${d.dose ? ` · ${d.dose}` : ""}`} sub={d.given ? `Gegeben${d.byUserId ? ` · ${name(d.byUserId)}` : ""}` : `${d.time} Uhr`} given={d.given} asUserId={as} />)}</div>
                  </div>
                )}
                {next.length > 0 && (
                  <div className="petsec"><div className="sect">📅 Nächste Termine</div>
                    {next.map(({ e, d }) => <div className="mev" key={`${e.key}${d}`}><b>{e.emoji ? `${e.emoji} ` : ""}{e.title}</b><small>{fmtDM(d)}{e.startTime ? `, ${e.startTime} Uhr` : ""}</small></div>)}
                  </div>
                )}
                {due.length > 0 && (
                  <div className="petsec"><div className="sect">🩺 Gesundheit</div>
                    {due.map((h) => <div className="mev" key={h.id}><b>{h.title}</b><small>{dueText(h.dueOn!, today)}</small></div>)}
                  </div>
                )}
                {(p.foodDays || p.foodItem) && (
                  <div className="petsec"><div className="sect">🍖 Futter</div>
                    <small className="hint">{left === null ? p.foodItem ?? "" : left > 0 ? `${p.foodItem ?? "Futter"} reicht noch etwa ${left} ${left === 1 ? "Tag" : "Tage"}` : `${p.foodItem ?? "Futter"} müsste aufgebraucht sein`}</small>
                    <FoodButtons petId={p.id} />
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      <h2 className="h3" style={{ padding: "0 1.5rem" }}>Abwesenheit und Vertretung</h2>
      <div className="list">
        {absences.length === 0 && <p className="hint">Niemand ist eingetragen. Wer nicht da ist, wird beim Abwechseln übersprungen und kann hier eine Vertretung für feste Tieraufgaben bekommen.</p>}
        {absences.map((a) => (
          <div className="row-item" key={a.id}>
            <span>{name(a.userId)}: {fmtDM(a.fromDate)} bis {fmtDM(a.toDate)}</span>
            <small className="hint">{a.substituteId ? `Vertretung: ${name(a.substituteId)}` : "ohne Vertretung"}</small>
            {ctx.canEdit && <span style={{ marginLeft: "auto" }}><DelBtn kind="absence" id={a.id!} /></span>}
          </div>
        ))}
        {ctx.canEdit && <div><ModalButton label="+ Abwesenheit eintragen" title="Abwesenheit" className="btn small"><AbsenceForm people={people} today={today} /></ModalButton></div>}
      </div>

      {bridge.length > 0 && (
        <>
          <h2 className="h3" style={{ padding: "0 1.5rem" }}>🌈 Regenbogenbrücke</h2>
          <div className="list">
            {bridge.map((p) => (
              <Link className="row-item memorial" key={p.id} href={`/tiere/${p.id}`} style={colorVars(p.colorKey)}>
                <Avatar p={{ name: p.name, colorKey: p.colorKey, emoji: p.emoji, photoName: p.photoName }} size="md" />
                <span>{p.name}</span>
                <small className="hint">{p.birthday ? `${p.birthday.slice(0, 4)} – ` : "bis "}{p.passedOn!.slice(0, 4)}</small>
              </Link>
            ))}
          </div>
        </>
      )}
      {ctx.canEdit && archived.length > 0 && (
        <>
          <h2 className="h3" style={{ padding: "0 1.5rem" }}>Archiv</h2>
          <div className="list">{archived.map((p) => <div className="row-item" key={p.id}><span>{p.emoji} {p.name}</span><Link className="btn small" style={{ marginLeft: "auto" }} href={`/tiere/${p.id}`}>Öffnen</Link></div>)}</div>
        </>
      )}
    </div>
  );
}
