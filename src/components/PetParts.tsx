"use client";
import { useCallback, useState } from "react";
import { useSafeTransition } from "@/lib/use-safe-transition";
import { ActionButton, ActionForm } from "./ActionForm";
import { Field } from "./Forms";
import { WhoDialog } from "./WhoDialog";
import { ColorPicker, PersonMulti, PersonPicker, PointsInput } from "./Pickers";
import {
  addCost, addPetDoc, addPetTemplates, addWeight, archivePet, rainbowBridge, deleteAbsence, deleteCost, deleteHealth, deleteMed, deletePet, deletePetDoc, deleteWeight, foodLow, foodOpened,
  logPet, markHealthDone, saveAbsence, saveHealth, saveMed, savePet, toggleDose, undoPetLog,
} from "@/app/pet-actions";
import { COST_CATEGORIES, HEALTH_PRESETS, SPECIES, speciesOf } from "@/lib/pet-core";
import type { Pet } from "@/db/schema";
import type { Person } from "@/lib/types";

// ---- Schnelleintrag: gefüttert, Gassi … ----
export type QuickItem = { kind: string; label: string; emoji: string; last: string | null; logId: number | null };
export function PetQuick({ petId, items, asUserId, people }: { petId: number; items: QuickItem[]; asUserId?: number; people: Person[] }) {
  const [pending, start] = useSafeTransition();
  const [again, setAgain] = useState<{ kind: string; text: string } | null>(null);
  const [err, setErr] = useState("");
  const [ask, setAsk] = useState<{ kind: string; force: boolean; task: string; points: number } | null>(null);
  const closeAsk = useCallback(() => setAsk(null), []);
  const run = (kind: string, force: boolean, picked?: number) => start(async () => {
    const r = await logPet(petId, kind, picked ?? asUserId, force, picked !== undefined);
    setErr(""); setAgain(null);
    if ("ask" in r) setAsk({ kind, force, ...r.ask });
    else if ("again" in r) setAgain({ kind, text: r.again });
    else if ("error" in r) setErr(r.error);
  });
  return (
    <div className="petquick" data-pet-quick={petId}>
      <div className="pqgrid">
        {items.map((i) => (
          <span className={`pq${i.last ? " done" : ""}`} key={i.kind}>
            <button type="button" disabled={pending} onClick={() => run(i.kind, false)} data-kind={i.kind}>
              <span className="pqe">{i.emoji}</span><b>{i.label}</b>{i.last && <small>{i.last}</small>}
            </button>
            {i.logId && <button type="button" className="pqundo" aria-label={`${i.label} zurücknehmen`} title="Zurücknehmen" disabled={pending} onClick={() => start(async () => { const r = await undoPetLog(i.logId!); setErr("error" in r ? r.error : ""); })}>↩</button>}
          </span>
        ))}
      </div>
      {again && (
        <div className="pqagain" role="alert">
          <span>{again.text} Nochmal eintragen?</span>
          <button type="button" className="btn small primary" onClick={() => run(again.kind, true)}>Ja, nochmal</button>
          <button type="button" className="btn small" onClick={() => setAgain(null)}>Nein</button>
        </div>
      )}
      {ask && <WhoDialog task={ask.task} points={ask.points} people={people} onClose={closeAsk} onPick={(id) => { setAsk(null); run(ask.kind, ask.force, id); }} />}
      {err && <p className="form-error">{err}</p>}
    </div>
  );
}

export function DoseButton({ medId, slot, label, sub, given, asUserId, disabled }: { medId: number; slot: string; label: string; sub: string; given: boolean; asUserId?: number; disabled?: boolean }) {
  const [pending, start] = useSafeTransition();
  const [err, setErr] = useState("");
  return (
    <button type="button" className={`dose${given ? " done" : ""}`} disabled={pending || disabled} aria-pressed={given} data-med={medId} data-slot={slot}
      onClick={() => start(async () => { const r = await toggleDose(medId, slot, asUserId); setErr("error" in r ? r.error : ""); })}>
      <span>💊</span><b>{label}</b><small>{err || sub}</small>
    </button>
  );
}

// ---- Formulare (nur Eltern) ----
export function PetForm({ pet, today }: { pet?: Pet; today?: string }) {
  const [species, setSpecies] = useState(pet?.species ?? "dog");
  const [bridgeOn, setBridgeOn] = useState(false);
  const [bridgeDay, setBridgeDay] = useState(today ?? "");
  return (
    <ActionForm action={savePet} submitLabel={pet ? "Speichern" : "Tier anlegen"}
      extra={pet && (
        <>
          {pet.active && <button type="button" className="btn" onClick={() => setBridgeOn((v) => !v)}>🌈 Regenbogenbrücke</button>}
          <ActionButton action={() => archivePet(pet.id, pet.active)} className="btn">{pet.active ? "Archivieren" : "Wieder aktivieren"}</ActionButton>
          <ActionButton action={() => deletePet(pet.id)} className="btn danger" confirm={`„${pet.name}“ mit allen Einträgen endgültig löschen? Zum Aufbewahren lieber archivieren.`}>Löschen</ActionButton>
        </>
      )}>
      {pet && <input type="hidden" name="id" value={pet.id} />}
      {pet && bridgeOn && (
        <div className="bridgebox">
          <p style={{ margin: 0 }}>Es tut uns leid. Das Profil von {pet.name} bleibt als Erinnerung erhalten. Aufgaben, Medikamente und Erinnerungen enden, Fotos und Verlauf bleiben.</p>
          <label className="field"><span className="lbl">Abschied am</span><input type="date" value={bridgeDay} onChange={(e) => setBridgeDay(e.target.value)} /></label>
          <ActionButton action={() => rainbowBridge(pet.id, bridgeDay)} className="btn primary">🌈 Auf die Regenbogenbrücke</ActionButton>
        </div>
      )}
      <Field label="Name"><input name="name" required maxLength={40} defaultValue={pet?.name} /></Field>
      <div className="row">
        <Field label="Tierart">
          <select name="species" value={species} onChange={(e) => setSpecies(e.target.value)}>
            {Object.entries(SPECIES).map(([k, v]) => <option key={k} value={k}>{v.emoji} {v.label}</option>)}
          </select>
        </Field>
        <Field label="Rasse (optional)"><input name="breed" maxLength={60} defaultValue={pet?.breed ?? ""} /></Field>
      </div>
      <div className="row">
        <Field label="Symbol"><input name="emoji" maxLength={4} defaultValue={pet?.emoji ?? ""} placeholder={speciesOf(species).emoji} /></Field>
        <Field label="Foto (optional)"><input type="file" name="photo" accept="image/*" /></Field>
      </div>
      {pet?.photoName && <label className="check"><input type="checkbox" name="removePhoto" /> Foto entfernen</label>}
      <Field label="Farbe" as="div"><ColorPicker name="colorKey" defaultValue={pet?.colorKey ?? "peach"} /></Field>
      <div className="row">
        <Field label="Geburtstag"><input type="date" name="birthday" defaultValue={pet?.birthday ?? ""} /></Field>
        <Field label="Zuhause seit"><input type="date" name="homeSince" defaultValue={pet?.homeSince ?? ""} /></Field>
      </div>
      <h3 className="h3" style={{ marginBottom: 0 }}>Tierarzt und Versicherung</h3>
      <Field label="Praxis"><input name="vetName" maxLength={80} defaultValue={pet?.vetName ?? ""} /></Field>
      <div className="row">
        <Field label="Telefon"><input name="vetPhone" maxLength={40} defaultValue={pet?.vetPhone ?? ""} /></Field>
        <Field label="Chipnummer"><input name="chip" maxLength={40} defaultValue={pet?.chip ?? ""} /></Field>
      </div>
      <Field label="Adresse der Praxis"><input name="vetAddress" maxLength={160} defaultValue={pet?.vetAddress ?? ""} /></Field>
      <Field label="Versicherung"><input name="insurance" maxLength={120} defaultValue={pet?.insurance ?? ""} /></Field>
      <h3 className="h3" style={{ marginBottom: 0 }}>Futter</h3>
      <div className="row">
        <Field label="Futter (kommt auf die Einkaufsliste)"><input name="foodItem" maxLength={80} defaultValue={pet?.foodItem ?? ""} placeholder="z. B. Trockenfutter 12 kg" /></Field>
        <Field label="Eine Packung reicht etwa (Tage)"><input type="number" name="foodDays" min={1} max={3650} defaultValue={pet?.foodDays ?? ""} /></Field>
      </div>
      <Field label="Notizen für Eltern (Allergien, Besonderheiten)"><textarea name="notes" rows={2} maxLength={1000} defaultValue={pet?.notes ?? ""} /></Field>
      <Field label="Hinweise für den Tiersitter"><textarea name="sitterNote" rows={3} maxLength={1500} defaultValue={pet?.sitterNote ?? ""} placeholder="z. B. Kater ist scheu, Medikament in Leberwurst geben" /></Field>
      <Field label="Notfallkontakt für den Tiersitter"><input name="sitterContact" maxLength={200} defaultValue={pet?.sitterContact ?? ""} placeholder="Name und Telefonnummer" /></Field>
    </ActionForm>
  );
}

export function TemplateForm({ pet, people }: { pet: Pet; people: Person[] }) {
  const sp = speciesOf(pet.species);
  return (
    <ActionForm action={addPetTemplates} submitLabel="Aufgaben anlegen">
      <input type="hidden" name="petId" value={pet.id} />
      <p className="lead">Vorschläge für {sp.label}. Du kannst alles später bei den Aufgaben ändern.</p>
      <Field label="Welche Aufgaben?" as="div">
        <div className="chips">
          {sp.templates.map((t) => <label className="opt" key={t.key}><input type="checkbox" name="tpl" value={t.key} defaultChecked />{t.emoji} {t.title}</label>)}
        </div>
      </Field>
      <Field label="Wer macht es?" as="div"><PersonPicker name="assigneeId" people={people} noneLabel="Allgemein" /></Field>
      <Field label="Oder abwechselnd (nach jedem Erledigen der Nächste)" as="div" hint="Wenn hier jemand gewählt ist, gilt der Wechsel statt der festen Person."><PersonMulti name="rotate" people={people} /></Field>
      <Field label="Punkte" as="div"><PointsInput name="points" defaultValue={1} /></Field>
      <label className="check"><input type="checkbox" name="needsApproval" /> Eltern müssen freigeben</label>
    </ActionForm>
  );
}

export function MedForm({ petId, med }: { petId: number; med?: { id: number; name: string; dose: string | null; times: string; startsOn: string; endsOn: string | null; stock: number | null } }) {
  return (
    <ActionForm action={saveMed} submitLabel={med ? "Speichern" : "Medikament anlegen"}
      extra={med && <ActionButton action={() => deleteMed(med.id)} className="btn danger" confirm="Dieses Medikament löschen?">Löschen</ActionButton>}>
      <input type="hidden" name="petId" value={petId} />
      {med && <input type="hidden" name="id" value={med.id} />}
      <Field label="Name"><input name="name" required maxLength={60} defaultValue={med?.name} /></Field>
      <div className="row">
        <Field label="Dosis"><input name="dose" maxLength={60} defaultValue={med?.dose ?? ""} placeholder="z. B. 1/2 Tablette" /></Field>
        <Field label="Uhrzeiten"><input name="times" required defaultValue={med?.times.replace(/,/g, ", ") ?? "08:00"} placeholder="08:00, 20:00" /></Field>
      </div>
      <div className="row">
        <Field label="Von"><input type="date" name="startsOn" defaultValue={med?.startsOn ?? ""} /></Field>
        <Field label="Bis (leer = dauerhaft)"><input type="date" name="endsOn" defaultValue={med?.endsOn ?? ""} /></Field>
      </div>
      <Field label="Vorrat (Anzahl Gaben, optional)" hint="Wird bei jeder Gabe heruntergezählt."><input type="number" name="stock" min={0} defaultValue={med?.stock ?? ""} /></Field>
    </ActionForm>
  );
}

export function HealthForm({ petId, item }: { petId: number; item?: { id: number; title: string; lastOn: string | null; everyDays: number | null; dueOn: string | null } }) {
  const [title, setTitle] = useState(item?.title ?? "");
  const [every, setEvery] = useState(item?.everyDays ? String(item.everyDays) : "");
  return (
    <ActionForm action={saveHealth} submitLabel={item ? "Speichern" : "Anlegen"}
      extra={item && <ActionButton action={() => deleteHealth(item.id)} className="btn danger" confirm="Diesen Eintrag löschen?">Löschen</ActionButton>}>
      <input type="hidden" name="petId" value={petId} />
      {item && <input type="hidden" name="id" value={item.id} />}
      {!item && (
        <Field label="Vorschlag" as="div">
          <div className="chips">
            {HEALTH_PRESETS.map((p) => <button type="button" key={p.title} className={`opt${title === p.title ? " on" : ""}`} onClick={() => { setTitle(p.title); setEvery(p.days ? String(p.days) : ""); }}>{p.title}</button>)}
          </div>
        </Field>
      )}
      <Field label="Titel"><input name="title" required maxLength={60} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
      <div className="row">
        <Field label="Zuletzt am"><input type="date" name="lastOn" defaultValue={item?.lastOn ?? ""} /></Field>
        <Field label="Wiederholt alle (Tage)"><input type="number" name="everyDays" min={1} max={3650} value={every} onChange={(e) => setEvery(e.target.value)} /></Field>
      </div>
      <Field label="Fällig am" hint="Leer: wird aus „zuletzt“ und dem Abstand berechnet."><input type="date" name="dueOn" defaultValue={item?.dueOn ?? ""} /></Field>
    </ActionForm>
  );
}

export function WeightForm({ petId, today }: { petId: number; today: string }) {
  return (
    <ActionForm action={addWeight} submitLabel="Eintragen">
      <input type="hidden" name="petId" value={petId} />
      <div className="row">
        <Field label="Gewicht (kg)"><input name="kg" required inputMode="decimal" placeholder="4,35" /></Field>
        <Field label="Datum"><input type="date" name="date" defaultValue={today} /></Field>
      </div>
    </ActionForm>
  );
}

export function CostForm({ petId, today }: { petId: number; today: string }) {
  return (
    <ActionForm action={addCost} submitLabel="Eintragen">
      <input type="hidden" name="petId" value={petId} />
      <div className="row">
        <Field label="Betrag (€)"><input name="amount" required inputMode="decimal" placeholder="45,90" /></Field>
        <Field label="Datum"><input type="date" name="date" defaultValue={today} /></Field>
      </div>
      <Field label="Art"><select name="category">{COST_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
      <Field label="Notiz (optional)"><input name="note" maxLength={120} /></Field>
    </ActionForm>
  );
}

export function DocForm({ petId }: { petId: number }) {
  return (
    <ActionForm action={addPetDoc} submitLabel="Hochladen">
      <input type="hidden" name="petId" value={petId} />
      <Field label="Bezeichnung"><input name="title" maxLength={80} placeholder="z. B. Impfpass" /></Field>
      <Field label="Datei (PDF, JPG, PNG, WebP, bis 7 MB)"><input type="file" name="file" required accept="application/pdf,image/*" /></Field>
      <p className="hint">Dokumente sind nur für Eltern sichtbar, nach dem Entsperren.</p>
    </ActionForm>
  );
}

export function AbsenceForm({ people, today, pets }: { people: Person[]; today: string; pets: boolean }) {
  return (
    <ActionForm action={saveAbsence} submitLabel="Eintragen">
      <Field label="Wer ist nicht da?" as="div"><PersonPicker name="userId" people={people} /></Field>
      <div className="row">
        <Field label="Von"><input type="date" name="fromDate" required defaultValue={today} /></Field>
        <Field label="Bis"><input type="date" name="toDate" required defaultValue={today} /></Field>
      </div>
      {pets && <Field label="Wer übernimmt die Tieraufgaben?" as="div" hint="Ohne Vertretung bleiben die Aufgaben bei der Person."><PersonPicker name="substituteId" people={people} noneLabel="Niemand" /></Field>}
    </ActionForm>
  );
}

// ---- kleine Knöpfe ----
export const FoodButtons = ({ petId }: { petId: number }) => (
  <span style={{ display: "flex", gap: ".4rem", flexWrap: "wrap" }}>
    <ActionButton action={() => foodLow(petId)} className="btn small" keepOpen>🛒 Futter fast leer</ActionButton>
    <ActionButton action={() => foodOpened(petId)} className="btn small" keepOpen>Neue Packung angebrochen</ActionButton>
  </span>
);
export const HealthDone = ({ id }: { id: number }) => <ActionButton action={() => markHealthDone(id)} className="btn small primary" keepOpen>Erledigt</ActionButton>;
export const DelBtn = ({ kind, id }: { kind: "weight" | "cost" | "doc" | "absence"; id: number }) => (
  <ActionButton action={() => (kind === "weight" ? deleteWeight(id) : kind === "cost" ? deleteCost(id) : kind === "doc" ? deletePetDoc(id) : deleteAbsence(id))} className="btn small" confirm="Löschen?" keepOpen>✕</ActionButton>
);
