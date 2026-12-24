import { redirect } from "next/navigation";
import { ListTabs } from "@/components/ListTabs";
import { ModalButton } from "@/components/Modal";
import { GearForm, GearStart, GearView, MetaList } from "@/components/TripGearParts";
import { TripImport } from "@/components/TripImport";
import { requireCtx } from "@/lib/auth";
import { nowIn } from "@/lib/dates";
import { listPets } from "@/lib/pets";
import { tripState } from "@/lib/trip-core";
import { listGear, listTripCategories, listTrips, listTripTypes } from "@/lib/trips";

export const dynamic = "force-dynamic";

export default async function VorlagenPage() {
  const ctx = await requireCtx();
  if (!ctx.canEdit) redirect("/listen/packen");
  const fam = ctx.family.id;
  const gear = listGear(fam);
  const types = listTripTypes(fam).map((t) => ({ id: t.id, name: t.name, emoji: t.emoji }));
  const cats = listTripCategories(fam).map((c) => ({ id: c.id, name: c.name, emoji: c.emoji }));
  const people = ctx.people.map((p) => ({ id: p.id, name: p.name }));
  const pets = listPets(fam).map((p) => ({ id: p.id, name: p.name, species: p.species }));
  const today = nowIn(ctx.tz).date;
  const trips = listTrips(fam).filter((t) => tripState(t, today) === "planned").map((t) => t.title);
  const opts = { types, cats, people, pets, trips };
  if (!gear.length && !types.length && !cats.length)
    return (
      <>
        <div className="toolbar"><ListTabs on="vorlagen" canEdit /></div>
        <GearStart opts={opts} />
      </>
    );
  const used = (key: "type" | "category", id: number) => gear.filter((g) => (key === "type" ? g.typeIds.includes(id) : g.categoryId === id)).length;
  return (
    <>
      <div className="toolbar">
        <ListTabs on="vorlagen" canEdit />
        <div className="grow" />
        <ModalButton label="Reisearten" title="Reisearten" className="btn small"><MetaList kind="type" rows={types.map((t) => ({ ...t, used: used("type", t.id) }))} /></ModalButton>
        <ModalButton label="Kategorien" title="Kategorien" className="btn small"><MetaList kind="category" rows={cats.map((c) => ({ ...c, used: used("category", c.id) }))} /></ModalButton>
        <ModalButton label="Importieren" title="Import aus SmartFamilyChecklist" className="btn small"><TripImport opts={opts} /></ModalButton>
        <ModalButton label="+ Eintrag" title="Neuer Vorlagen-Eintrag" className="btn primary small"><GearForm opts={opts} /></ModalButton>
      </div>
      <GearView gear={gear} opts={opts} />
    </>
  );
}
