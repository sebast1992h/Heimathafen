// Wer ist wann nicht da? Steht bei der Familie, weil es für alle wechselnden Aufgaben gilt, nicht nur für Tiere.
import { AbsenceForm, DelBtn } from "@/components/PetParts";
import { ModalButton } from "@/components/Modal";
import type { Ctx } from "@/lib/auth";
import { fmtDM, nowIn } from "@/lib/dates";
import { getAbsences, listPets } from "@/lib/pets";

export function AbsenceSection({ ctx }: { ctx: Ctx }) {
  const today = nowIn(ctx.tz).date;
  const rows = getAbsences(ctx.family.id).filter((a) => a.toDate >= today).sort((a, b) => a.fromDate.localeCompare(b.fromDate));
  const pets = listPets(ctx.family.id).length > 0;
  const name = (id: number | null) => ctx.people.find((p) => p.id === id)?.name ?? "?";
  const people = ctx.people.map((p) => ({ id: p.id, name: p.name, colorKey: p.colorKey, emoji: p.emoji, photoName: p.photoName }));
  return (
    <>
      <h2 className="h3" id="abwesenheit">Abwesenheit</h2>
      <div className="list">
        <p className="hint">Wer nicht da ist, wird bei wechselnden Aufgaben übersprungen. Aufgaben mit fester Person bleiben bei ihr{pets ? ", bei Tieraufgaben kann jemand vertreten" : ""}.</p>
        {rows.map((a) => (
          <div className="row-item" key={a.id}>
            <span>{name(a.userId)}: {fmtDM(a.fromDate)} bis {fmtDM(a.toDate)}</span>
            {pets && <small className="hint">{a.substituteId ? `Vertretung Tiere: ${name(a.substituteId)}` : "ohne Vertretung"}</small>}
            {ctx.canEdit && <span style={{ marginLeft: "auto" }}><DelBtn kind="absence" id={a.id!} /></span>}
          </div>
        ))}
        {ctx.canEdit && <div><ModalButton label="+ Abwesenheit eintragen" title="Abwesenheit" className="btn small"><AbsenceForm people={people} today={today} pets={pets} /></ModalButton></div>}
      </div>
    </>
  );
}
