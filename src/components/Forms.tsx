"use client";
import { useState, type ReactNode } from "react";
import { ActionButton, ActionForm } from "./ActionForm";
import { useWriteTargets } from "./TargetsContext";
import { ColorPicker, EmojiPicker, MinutesInput, PersonMulti, PersonPicker, PointsInput } from "./Pickers";
import {
  deleteChore, returnToBacklog, saveBacklogItem, deleteEvent, deleteGoogleEvent, deleteList, deleteReward, deleteUser, requestRedemption, saveChore, saveEvent, saveList, saveReward, saveUser, unlock,
} from "@/app/actions";
import { DAY_SHORT } from "@/lib/dates";
import type { Chore, EventRow, Reward, User } from "@/db/schema";
import type { lists } from "@/db/schema";
import type { Person } from "@/lib/types";

function Field({ label, hint, as = "label", children }: { label: string; hint?: string; as?: "label" | "div"; children: ReactNode }) {
  const Tag = as;
  return (
    <Tag className="field">
      <span className="lbl">{label}</span>
      {children}
      {hint && <small className="hint">{hint}</small>}
    </Tag>
  );
}

export function EventForm({ people, ev, today, google }: { people: Person[]; ev?: EventRow; today: string; google?: { sourceId: number; extId: number } }) {
  const [allDay, setAllDay] = useState(ev?.allDay ?? false);
  const { targets, defaultTarget } = useWriteTargets();
  const [target, setTarget] = useState(defaultTarget);
  return (
    <ActionForm
      action={saveEvent}
      submitLabel={ev ? "Speichern" : "Termin anlegen"}
      extra={ev && <ActionButton action={() => (google ? deleteGoogleEvent(google.extId) : deleteEvent(ev.id))} className="btn danger" confirm={google ? "Diesen Termin auch in Google löschen? Bei Serien nur diesen einen." : "Diesen Termin löschen?"}>Löschen</ActionButton>}
    >
      {ev && !google && <input type="hidden" name="id" value={ev.id} />}
      {google ? (
        <>
          <input type="hidden" name="target" value={`g:${google.sourceId}`} />
          <input type="hidden" name="extId" value={google.extId} />
          <p className="hint" style={{ marginTop: 0 }}>Dieser Termin liegt in Google. Änderungen werden dorthin geschrieben, bei Serien gelten sie nur für diesen Termin.</p>
        </>
      ) : ev ? (
        <input type="hidden" name="target" value="local" />
      ) : (
        targets.length > 1 && (
          <Field label="Speichern in">
            <select name="target" value={target} onChange={(e) => setTarget(e.target.value)}>
              {targets.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </Field>
        )
      )}
      <Field label="Titel"><input name="title" required defaultValue={ev?.title} /></Field>
      <Field label="Symbol" as="div"><EmojiPicker name="emoji" defaultValue={ev?.emoji ?? "📅"} /></Field>
      <Field label="Wer" as="div" hint="Mehrere möglich. Nichts gewählt bedeutet ganze Familie."><PersonMulti name="personId" people={people} defaultValue={ev?.personIds ?? ""} /></Field>
      <div className="row">
        <Field label={allDay ? "Von" : "Datum"}><input type="date" name="date" required defaultValue={ev?.date ?? today} /></Field>
        {allDay && <Field label="Bis"><input type="date" name="endDate" defaultValue={ev?.endDate ?? ""} /></Field>}
      </div>
      <label className="check"><input type="checkbox" name="allDay" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} /> Ganztägig</label>
      {!allDay && (
        <div className="row">
          <Field label="Beginn"><input type="time" name="startTime" required defaultValue={ev?.startTime ?? "09:00"} /></Field>
          <Field label="Ende"><input type="time" name="endTime" required defaultValue={ev?.endTime ?? "10:00"} /></Field>
        </div>
      )}
      {!google && <Field label="Wiederholung">
        <select name="repeat" defaultValue={ev?.repeat ?? "none"}>
          <option value="none">Einmalig</option>
          <option value="daily">Täglich</option>
          <option value="weekly">Wöchentlich</option>
          <option value="monthly">Monatlich</option>
          <option value="yearly">Jährlich</option>
        </select>
      </Field>}
      <Field label="Ort (optional)"><input name="location" defaultValue={ev?.location ?? ""} /></Field>
    </ActionForm>
  );
}

export function ChoreForm({ people, chore, today, defaultAssignee, defaultTimeOfDay }: { people: Person[]; chore?: Chore; today: string; defaultAssignee?: number; defaultTimeOfDay?: string }) {
  const days = (chore?.days ?? "").split(",").filter(Boolean);
  const [once, setOnce] = useState(!!chore?.onceDate);
  return (
    <ActionForm
      action={saveChore}
      submitLabel={chore ? "Speichern" : "Aufgabe anlegen"}
      extra={chore && (
        <>
          <ActionButton action={() => deleteChore(chore.id)} className="btn danger" confirm="Diese Aufgabe löschen?">Löschen</ActionButton>
          {chore.onceDate && <ActionButton action={() => returnToBacklog(chore.id)} className="btn">Zurück ins Backlog</ActionButton>}
        </>
      )}
    >
      {chore && <input type="hidden" name="id" value={chore.id} />}
      <Field label="Titel"><input name="title" required defaultValue={chore?.title} /></Field>
      <Field label="Symbol" as="div"><EmojiPicker name="emoji" defaultValue={chore?.emoji ?? "🧹"} /></Field>
      <Field label="Wer" as="div"><PersonPicker name="assigneeId" people={people} defaultValue={String(chore ? chore.assigneeId ?? "" : defaultAssignee ?? "")} noneLabel="Allgemein" /></Field>
      <Field label="Wann am Tag" as="div">
        <div className="chips">
          {([["morning", "☀️ Morgens"], ["day", "📋 Tagsüber"], ["evening", "🌙 Abends"]] as const).map(([v, l]) => (
            <label className="opt" key={v}><input type="radio" name="timeOfDay" value={v} defaultChecked={(chore?.timeOfDay ?? defaultTimeOfDay ?? "day") === v} />{l}</label>
          ))}
        </div>
      </Field>
      <Field label="Wie oft" as="div">
        <div className="chips">
          <label className="opt"><input type="radio" name="recurrence" value="repeat" checked={!once} onChange={() => setOnce(false)} />Wiederkehrend</label>
          <label className="opt"><input type="radio" name="recurrence" value="once" checked={once} onChange={() => setOnce(true)} />Einmalig</label>
        </div>
      </Field>
      {once ? (
        <Field label="An welchem Tag"><input type="date" name="onceDate" required defaultValue={chore?.onceDate ?? today} /></Field>
      ) : (
        <Field label="An welchen Tagen" as="div" hint="Nichts gewählt bedeutet täglich.">
          <div className="chips">
            {DAY_SHORT.map((d, i) => (
              <label className="opt" key={d}><input type="checkbox" name="day" value={i + 1} defaultChecked={days.includes(String(i + 1))} />{d}</label>
            ))}
          </div>
        </Field>
      )}
      <Field label="Geschätzte Zeit" as="div" hint="Optional. Die Summe pro Person und Tag wird in der Aufgabenansicht gezeigt."><MinutesInput name="estimateMinutes" defaultValue={chore?.estimateMinutes ?? null} /></Field>
      <Field label="Punkte" as="div" hint="So viele Punkte gibt es, wenn die Aufgabe erledigt und freigegeben ist."><PointsInput name="points" defaultValue={chore?.points ?? 1} /></Field>
      <label className="check"><input type="checkbox" name="needsApproval" defaultChecked={chore?.needsApproval ?? true} /> Eltern müssen freigeben</label>
    </ActionForm>
  );
}

/** Backlog-Aufgabe: ohne Tag, mit möglichen Personen (die Entscheidung fällt beim Zuweisen). */
export function BacklogForm({ people, chore }: { people: Person[]; chore?: Chore }) {
  return (
    <ActionForm
      action={saveBacklogItem}
      submitLabel={chore ? "Speichern" : "Ins Backlog legen"}
      extra={chore && <ActionButton action={() => deleteChore(chore.id)} className="btn danger" confirm="Diese Aufgabe löschen?">Löschen</ActionButton>}
    >
      {chore && <input type="hidden" name="id" value={chore.id} />}
      <Field label="Titel"><input name="title" required defaultValue={chore?.title} /></Field>
      <Field label="Symbol" as="div"><EmojiPicker name="emoji" defaultValue={chore?.emoji ?? "📝"} /></Field>
      <Field label="Wer könnte das machen?" as="div" hint="Mehrere möglich. Beim Zuweisen auf einen Tag wählst du eine Person aus.">
        <PersonMulti name="personId" people={people} defaultValue={chore?.candidateIds ?? ""} />
      </Field>
      <Field label="Geschätzte Zeit" as="div" hint="Optional."><MinutesInput name="estimateMinutes" defaultValue={chore?.estimateMinutes ?? null} /></Field>
      <Field label="Wann am Tag" as="div">
        <div className="chips">
          {([["morning", "☀️ Morgens"], ["day", "📋 Tagsüber"], ["evening", "🌙 Abends"]] as const).map(([v, l]) => (
            <label className="opt" key={v}><input type="radio" name="timeOfDay" value={v} defaultChecked={(chore?.timeOfDay ?? "day") === v} />{l}</label>
          ))}
        </div>
      </Field>
      <Field label="Punkte" as="div"><PointsInput name="points" defaultValue={chore?.points ?? 1} /></Field>
      <label className="check"><input type="checkbox" name="needsApproval" defaultChecked={chore?.needsApproval ?? true} /> Eltern müssen freigeben</label>
    </ActionForm>
  );
}

export function RewardForm({ reward }: { reward?: Reward }) {
  return (
    <ActionForm
      action={saveReward}
      submitLabel={reward ? "Speichern" : "Schatz anlegen"}
      extra={reward && <ActionButton action={() => deleteReward(reward.id)} className="btn danger" confirm="Diesen Schatz löschen?">Löschen</ActionButton>}
    >
      {reward && <input type="hidden" name="id" value={reward.id} />}
      <Field label="Titel"><input name="title" required defaultValue={reward?.title} /></Field>
      <Field label="Symbol" as="div"><EmojiPicker name="emoji" defaultValue={reward?.emoji ?? "🍦"} /></Field>
      <Field label="Preis in Punkten"><input type="number" name="cost" min={1} required defaultValue={reward?.cost ?? 10} /></Field>
    </ActionForm>
  );
}

export function UserForm({ user, canDelete }: { user?: User; canDelete?: boolean }) {
  return (
    <ActionForm
      action={saveUser}
      submitLabel={user ? "Speichern" : "Profil anlegen"}
      extra={user && canDelete && <ActionButton action={() => deleteUser(user.id)} className="btn danger" confirm={`${user.name} wirklich löschen?`}>Löschen</ActionButton>}
    >
      {user && <input type="hidden" name="id" value={user.id} />}
      <Field label="Name"><input name="name" required defaultValue={user?.name} /></Field>
      <Field label="Farbe" as="div"><ColorPicker name="colorKey" defaultValue={user?.colorKey ?? "teal"} /></Field>
      <Field label="Symbol statt Initiale" as="div"><EmojiPicker name="emoji" defaultValue={user?.emoji ?? ""} allowNone /></Field>
      <Field label="Foto (optional)" hint="Ersetzt Symbol und Initiale. Am besten JPG oder PNG, es wird quadratisch zugeschnitten.">
        <input type="file" name="photo" accept="image/*" />
      </Field>
      {user?.photoName && <label className="check"><input type="checkbox" name="removePhoto" /> Foto entfernen</label>}
      {user?.role !== "admin" && (
        <Field label="Rolle">
          <select name="role" defaultValue={user?.role === "parent" ? "parent" : "child"}>
            <option value="child">Kind</option>
            <option value="parent">Elternteil</option>
          </select>
        </Field>
      )}
      <Field label="Weitere Namen im Google-Kalender (optional)" hint="Zum Beispiel „Mami, Mutti“, wenn Termine so beginnen (Mami: Friseur). Der Profilname gilt immer.">
        <input name="aliases" defaultValue={user?.aliases ?? ""} autoComplete="off" />
      </Field>
      <Field label="E-Mail für die Anmeldung (optional)" hint="Ohne E-Mail wählt die Person ihr Profil nur am Display.">
        <input type="email" name="email" defaultValue={user?.email ?? ""} autoComplete="off" />
      </Field>
      <Field label="Passwort" hint={user ? "Leer lassen, um es nicht zu ändern." : "Mindestens 8 Zeichen, nur mit E-Mail nötig."}>
        <input type="password" name="password" autoComplete="new-password" />
      </Field>
      <Field label="PIN zum Entsperren" hint="Nur für Eltern: 4 bis 8 Ziffern. Leer lassen, um sie nicht zu ändern.">
        <input name="pin" inputMode="numeric" pattern="\d{4,8}" autoComplete="off" />
      </Field>
    </ActionForm>
  );
}

export function ListForm({ list }: { list?: typeof lists.$inferSelect }) {
  return (
    <ActionForm
      action={saveList}
      submitLabel={list ? "Speichern" : "Liste anlegen"}
      extra={list && <ActionButton action={() => deleteList(list.id)} className="btn danger" confirm="Diese Liste mit allen Einträgen löschen?">Löschen</ActionButton>}
    >
      {list && <input type="hidden" name="id" value={list.id} />}
      <Field label="Name"><input name="title" required defaultValue={list?.title} /></Field>
      <Field label="Symbol" as="div"><EmojiPicker name="emoji" defaultValue={list?.emoji ?? "🛒"} /></Field>
      <label className="check"><input type="checkbox" name="grouped" defaultChecked={list?.grouped ?? true} /> Nach Kategorien gruppieren (Obst, Milch, Vorrat …)</label>
    </ActionForm>
  );
}

export function UnlockForm() {
  return (
    <ActionForm action={unlock} submitLabel="Entsperren">
      <p className="lead">Mit der PIN eines Elternteils kannst du 2 Minuten lang bearbeiten und freigeben.</p>
      <Field label="PIN"><input type="password" name="pin" inputMode="numeric" autoFocus required autoComplete="off" /></Field>
    </ActionForm>
  );
}

export function RedeemForm({ rewardId, people, defaultPerson }: { rewardId: number; people: Person[]; defaultPerson: number | null }) {
  return (
    <ActionForm action={(fd) => requestRedemption(rewardId, fd)} submitLabel="Einlösen anfragen">
      <p className="lead">Ein Elternteil bestätigt die Anfrage. Erst dann werden die Punkte abgezogen.</p>
      <Field label="Wer löst ein?" as="div"><PersonPicker name="personId" people={people} defaultValue={String(defaultPerson ?? "")} /></Field>
    </ActionForm>
  );
}
