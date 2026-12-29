import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { chores, petMeds } from "@/db/schema";
import { PrintButton } from "@/components/PrintButton";
import { requireCtx } from "@/lib/auth";
import { ageText, speciesOf } from "@/lib/pet-core";
import { getPet } from "@/lib/pets";
import { repeatLabel } from "@/lib/rules";
import { nowIn } from "@/lib/dates";

export const dynamic = "force-dynamic";
const TOD: Record<string, string> = { morning: "Morgens", day: "Tagsüber", evening: "Abends" };

/** Druckfreundliche Übersicht für den Tiersitter: nur das Tier, keine anderen Familiendaten, keine Kosten, keine Dokumente. */
export default async function SitterPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx();
  if (!ctx.canEdit) return <main className="sitter"><p>Bitte zuerst entsperren (Schloss 🔒 in der Kopfzeile) und die Seite neu laden.</p></main>;
  const pet = getPet(ctx.family.id, Number((await params).id));
  if (!pet) notFound();
  const db = getDb(), today = nowIn(ctx.tz).date;
  const list = db.select().from(chores).where(and(eq(chores.petId, pet.id), eq(chores.active, true))).all()
    .sort((a, b) => ["morning", "day", "evening"].indexOf(a.timeOfDay) - ["morning", "day", "evening"].indexOf(b.timeOfDay));
  const meds = db.select().from(petMeds).where(eq(petMeds.petId, pet.id)).all().filter((m) => m.active && (!m.endsOn || m.endsOn >= today));
  const age = ageText(pet.birthday, today);
  return (
    <main className="sitter">
      <div className="noprint"><PrintButton /></div>
      <h1>{pet.emoji} {pet.name}</h1>
      <p>{speciesOf(pet.species).label}{pet.breed ? `, ${pet.breed}` : ""}{age ? ` · ${age}` : ""}</p>
      {pet.photoName && /* eslint-disable-next-line @next/next/no-img-element */ <img src={`/api/img/${pet.photoName}`} alt="" className="sitterphoto" />}
      {pet.sitterNote && <><h2>Wichtig</h2><p className="pre">{pet.sitterNote}</p></>}
      <h2>Tagesablauf</h2>
      {list.length === 0 ? <p>Keine festen Aufgaben eingetragen.</p> : (
        <table><tbody>{list.map((c) => <tr key={c.id}><td>{TOD[c.timeOfDay]}</td><td>{c.emoji} {c.title}</td><td>{repeatLabel(c.days, c.onceDate, null, c)}</td></tr>)}</tbody></table>
      )}
      {pet.foodItem && <><h2>Futter</h2><p>{pet.foodItem}</p></>}
      {meds.length > 0 && (<><h2>Medikamente</h2><table><tbody>{meds.map((m) => <tr key={m.id}><td>💊 {m.name}</td><td>{m.dose ?? ""}</td><td>{m.times.replace(/,/g, ", ")} Uhr{m.endsOn ? `, bis ${m.endsOn.slice(8)}.${m.endsOn.slice(5, 7)}.` : ""}</td></tr>)}</tbody></table></>)}
      <h2>Tierarzt</h2>
      <p>{pet.vetName || "nicht eingetragen"}{pet.vetPhone ? `, Tel. ${pet.vetPhone}` : ""}{pet.vetAddress ? `, ${pet.vetAddress}` : ""}</p>
      {pet.chip && <p>Chipnummer: {pet.chip}</p>}
      <h2>Notfallkontakt</h2>
      <p>{pet.sitterContact || "nicht eingetragen"}</p>
      {pet.notes && <><h2>Gesundheit und Besonderheiten</h2><p className="pre">{pet.notes}</p></>}
    </main>
  );
}
