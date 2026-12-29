"use client";
import { RhythmFields } from "./RhythmFields";
import { useState, type ReactNode } from "react";
import { ActionButton, ActionForm } from "./ActionForm";
import { Avatar } from "./Avatar";
import { colorVars } from "@/lib/colors";
import { useWriteTargets } from "./TargetsContext";
import { ColorPicker, EmojiPicker, MinutesInput, PersonChoice, PersonMulti, PersonPicker, PointsInput } from "./Pickers";
import {
  deleteChore, returnToBacklog, saveBacklogItem, saveViewSettings, saveBoardSettings, saveFrameSettings, addFramePhoto, deleteFramePhoto, saveLesson, saveMorningSettings, findPlaces, deleteLesson, deleteEvent, deleteGoogleEvent, deleteList, deleteReward, deleteUser, requestRedemption, saveChore, saveEvent, saveList, saveReward, saveUser, unlock,
} from "@/app/actions";
import { DAY_SHORT, dowLabel, fmtDM } from "@/lib/dates";
import type { Chore, EventRow, Lesson, Reward, User } from "@/db/schema";
import { STATES } from "@/lib/holidays";
import type { ViewSettings } from "@/lib/view-settings";
import type { MorningSettings } from "@/lib/morning-core";
import type { FrameSettings } from "@/lib/frame-core";
import type { BoardSettings } from "@/lib/board-core";
import { useRouter } from "next/navigation";
import { useExpeditions, usePets } from "./PetsContext";
import { KINDS } from "@/lib/pet-core";
import type { lists } from "@/db/schema";
import type { Person } from "@/lib/types";

export function Field({ label, hint, as = "label", children }: { label: string; hint?: string; as?: "label" | "div"; children: ReactNode }) {
  const Tag = as;
  return (
    <Tag className="field">
      <span className="lbl">{label}</span>
      {children}
      {hint && <small className="hint">{hint}</small>}
    </Tag>
  );
}

/** `day`: der angetippte Tag, bei Serien nicht unbedingt der erste */
type EventFormProps = { people: Person[]; ev?: EventRow; day?: string; today: string; google?: { sourceId: number; extId: number } };

/** Termin anlegen oder bearbeiten. Bei vorhandenem Termin gibt es "Duplizieren": gleiche Angaben als neuer Termin. */
export function EventForm(props: EventFormProps) {
  const [copy, setCopy] = useState(false);
  return <EventFormInner key={copy ? "copy" : "edit"} {...props} asCopy={copy} onCopy={() => setCopy(true)} />;
}

function EventFormInner({ people, ev: given, day, today, google, asCopy, onCopy }: EventFormProps & { asCopy: boolean; onCopy: () => void }) {
  const ev = given;
  const pets = usePets();
  const editing = !!ev && !asCopy;
  const series = editing && !google && ev.repeat !== "none" && !!day;
  const [scope, setScope] = useState<"one" | "all">("one"); // bei Serien: nur dieser Termin oder alle
  const one = series && scope === "one";
  const dayText = day ? `${dowLabel(day)}, ${fmtDM(day)}` : "";
  const [allDay, setAllDay] = useState(ev?.allDay ?? false);
  const { targets, defaultTarget } = useWriteTargets();
  const [target, setTarget] = useState(defaultTarget);
  return (
    <ActionForm
      action={saveEvent}
      submitLabel={series && !one ? "Alle Termine ändern" : one ? "Nur diesen ändern" : editing ? "Speichern" : asCopy ? "Kopie anlegen" : "Termin anlegen"}
      extra={editing && <><button type="button" className="btn" onClick={onCopy}>Duplizieren</button><ActionButton action={() => (google ? deleteGoogleEvent(google.extId) : deleteEvent(ev.id, one ? day : undefined))} className="btn danger"
        confirm={google ? "Diesen Termin auch in Google löschen? Bei Serien nur diesen einen." : one ? `Nur „${ev.title}“ am ${dayText} löschen? Die anderen Termine der Serie bleiben.`
          : series ? `Die ganze Serie „${ev.title}“ löschen? Alle Termine verschwinden, auch die vergangenen.` : "Diesen Termin löschen?"}>{one ? "Diesen löschen" : series ? "Serie löschen" : "Löschen"}</ActionButton></>}
    >
      {asCopy && <p className="hint" style={{ marginTop: 0 }}>Kopie von „{ev?.title}“. Ändere bei Bedarf Datum und Uhrzeit, dann „Kopie anlegen“.</p>}
      {editing && !google && <input type="hidden" name="id" value={ev!.id} />}
      {one && <input type="hidden" name="onlyDay" value={day} />}
      {series && (
        <Field label={`Wiederholt sich ${{ daily: "täglich", weekly: "wöchentlich", monthly: "monatlich", yearly: "jährlich" }[ev.repeat as string] ?? ""}. Was möchtest du ändern?`} as="div">
          <div className="scopeseg" role="radiogroup" aria-label="Was möchtest du ändern?">
            {([["one", `Nur ${dayText}`], ["all", "Alle Termine"]] as const).map(([k, l]) => (
              <button key={k} type="button" role="radio" aria-checked={scope === k} className={scope === k ? "on" : ""} onClick={() => setScope(k)}>{l}</button>
            ))}
          </div>
        </Field>
      )}
      {google && editing ? (
        <>
          <input type="hidden" name="target" value={`g:${google.sourceId}`} />
          <input type="hidden" name="extId" value={google.extId} />
          <p className="hint" style={{ marginTop: 0 }}>Dieser Termin liegt in Google. Änderungen werden dorthin geschrieben, bei Serien gelten sie nur für diesen Termin.</p>
        </>
      ) : google ? (
        <input type="hidden" name="target" value={`g:${google.sourceId}`} />
      ) : editing ? (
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
      {pets.length > 0 && !google && (
        <Field label="Haustier (optional)" hint="z. B. für Tierarzttermine. Der Termin erscheint dann auch beim Tier.">
          <select name="petId" defaultValue={ev?.petId ?? ""}>
            <option value="">Kein Tier</option>
            {pets.map((p) => <option key={p.id} value={p.id}>{p.emoji} {p.name}</option>)}
          </select>
        </Field>
      )}
      <div className="row">
        <Field label={series && !one ? "Erster Termin" : allDay ? "Von" : "Datum"}><input key={scope} type="date" name="date" required defaultValue={(one || (asCopy && ev?.repeat !== "none") ? day : undefined) ?? ev?.date ?? today} /></Field>
        {allDay && <Field label="Bis"><input type="date" name="endDate" defaultValue={ev?.endDate ?? ""} /></Field>}
      </div>
      <label className="check"><input type="checkbox" name="allDay" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} /> Ganztägig</label>
      {!allDay && (
        <div className="row">
          <Field label="Beginn"><input type="time" name="startTime" required defaultValue={ev?.startTime ?? "09:00"} /></Field>
          <Field label="Ende"><input type="time" name="endTime" required defaultValue={ev?.endTime ?? "10:00"} /></Field>
        </div>
      )}
      {!google && !one && <Field label="Wiederholung">
        <select name="repeat" defaultValue={ev?.repeat ?? "none"}>
          <option value="none">Einmalig</option>
          <option value="daily">Täglich</option>
          <option value="weekly">Wöchentlich</option>
          <option value="monthly">Monatlich</option>
          <option value="yearly">Jährlich</option>
        </select>
      </Field>}
      <Field label="Ort (optional)"><input name="location" defaultValue={ev?.location ?? ""} /></Field>
      {!google && allDay && (
        <label className="check"><input type="checkbox" name="noSchool" defaultChecked={ev?.noSchool ?? false} /> Kein Unterricht oder Kita zu (Stundenplan und Schultasche entfallen). Für bewegliche Ferientage, Brückentage, Schließtage.</label>
      )}
      {!google && !(allDay) && (
        <Field label="Erinnerung" hint="Standard ist die Einstellung der jeweiligen Person (Verwaltung → Benachrichtigungen).">
          <select name="remindMin" defaultValue={ev?.remindMin == null ? "" : ev.remindMin === -1 ? "none" : String(ev.remindMin)}>
            <option value="">Standard</option>
            <option value="none">Keine Erinnerung</option>
            <option value="0">Bei Beginn</option>
            <option value="5">5 Minuten vorher</option>
            <option value="15">15 Minuten vorher</option>
            <option value="30">30 Minuten vorher</option>
            <option value="60">1 Stunde vorher</option>
            <option value="120">2 Stunden vorher</option>
            <option value="1440">1 Tag vorher</option>
          </select>
        </Field>
      )}
    </ActionForm>
  );
}

type ChoreFormProps = { people: Person[]; chore?: Chore; today: string; defaultAssignee?: number; defaultTimeOfDay?: string };

/** Aufgabe anlegen oder bearbeiten, mit "Duplizieren" für eine Kopie. */
export function ChoreForm(props: ChoreFormProps) {
  const [copy, setCopy] = useState(false);
  return <ChoreFormInner key={copy ? "copy" : "edit"} {...props} asCopy={copy} onCopy={() => setCopy(true)} />;
}

function ChoreFormInner({ people, chore: given, today, defaultAssignee, defaultTimeOfDay, asCopy, onCopy }: ChoreFormProps & { asCopy: boolean; onCopy: () => void }) {
  const chore = given;
  const pets = usePets();
  const expeds = useExpeditions();
  const editing = !!chore && !asCopy;
  const [once, setOnce] = useState(!!chore?.onceDate);
  // Beim Neuanlegen mehrere Personen und Tageszeiten: daraus wird je Kombination eine Aufgabe ("" = Allgemein)
  const [who, setWho] = useState<string[]>([String((chore ? chore.assigneeId : defaultAssignee) ?? "")]);
  const [times, setTimes] = useState<string[]>(() => [chore?.timeOfDay ?? defaultTimeOfDay].filter((t) => t !== undefined)); // nichts gewählt = Tagsüber
  const [rotating, setRotating] = useState(false);
  const toggleWho = (id: string) => setWho((cur) => {
    if (!id) return [""];
    const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur.filter(Boolean), id];
    return next.length ? next : [""];
  });
  const toggleTime = (t: string) => setTimes((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]));
  const count = editing ? 1 : (rotating && !once ? 1 : who.length) * Math.max(1, times.length);
  const TIMES = [["morning", "☀️ Morgens"], ["day", "📋 Tagsüber"], ["evening", "🌙 Abends"]] as const;
  return (
    <ActionForm
      action={saveChore}
      submitLabel={editing ? "Speichern" : count > 1 ? `${count} Aufgaben anlegen` : asCopy ? "Kopie anlegen" : "Aufgabe anlegen"}
      extra={editing && chore && (
        <>
          <button type="button" className="btn" onClick={onCopy}>Duplizieren</button>
          <ActionButton action={() => deleteChore(chore.id)} className="btn danger" confirm={chore.onceDate ? "Diese Aufgabe löschen?" : `„${chore.title}“ für alle Tage löschen?`}>Löschen</ActionButton>
          {chore.onceDate && <ActionButton action={() => returnToBacklog(chore.id)} className="btn">Zurück ins Backlog</ActionButton>}
        </>
      )}
    >
      {asCopy && <p className="hint" style={{ marginTop: 0 }}>Kopie von „{chore?.title}“. Ändere bei Bedarf Person, Tag oder Zeit.</p>}
      {editing && chore && <input type="hidden" name="id" value={chore.id} />}
      {editing && !chore?.onceDate && <p className="hint" style={{ marginTop: 0 }}>Änderungen gelten für alle Tage, an denen die Aufgabe ansteht.</p>}
      <Field label="Titel"><input name="title" required defaultValue={chore?.title} /></Field>
      <Field label="Symbol" as="div"><EmojiPicker name="emoji" defaultValue={chore?.emoji ?? "🧹"} /></Field>
      <Field label="Wer" as="div" hint={editing ? undefined : rotating && !once ? "Beim Abwechseln gilt die Auswahl weiter unten." : "Mehrere möglich: Jede Person bekommt eine eigene Aufgabe."}>
        {editing
          ? <PersonPicker name="assigneeId" people={people} defaultValue={String(chore?.assigneeId ?? "")} noneLabel="Allgemein" />
          : <PersonChoice name="assigneeId" people={people} value={who} onToggle={toggleWho} noneLabel="Allgemein" />}
      </Field>
      {pets.length > 0 && (
        <>
          <Field label="Haustier (optional)">
            <select name="petId" defaultValue={chore?.petId ?? ""}>
              <option value="">Kein Tier</option>
              {pets.map((p) => <option key={p.id} value={p.id}>{p.emoji} {p.name}</option>)}
            </select>
          </Field>
          <Field label="Pflegeart (nur mit Tier)" hint="Beim Erledigen wird es automatisch im Tierprotokoll eingetragen („schon gefüttert?“).">
            <select name="petKind" defaultValue={chore?.petKind ?? ""}>
              <option value="">Keine</option>
              {Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v.emoji} {v.label}</option>)}
            </select>
          </Field>
          {!once && <Field label="Abwechselnd (nur mit Tier, jede Woche oder jeden Termin der Nächste)" as="div" hint="Ist hier jemand gewählt, gilt der Wechsel statt der festen Person."><div onChange={(e) => setRotating(!!e.currentTarget.querySelector("input:checked"))}><PersonMulti name="rotate" people={people} defaultValue={chore?.rotateIds ?? ""} /></div></Field>}
        </>
      )}
      <Field label="Wann am Tag" as="div" hint={editing ? undefined : "Mehrere möglich. Nichts gewählt bedeutet tagsüber."}>
        <div className="chips">
          {TIMES.map(([v, l]) => (
            <label className="opt" key={v}>
              {editing
                ? <input type="radio" name="timeOfDay" value={v} defaultChecked={(chore?.timeOfDay ?? "day") === v} />
                : <input type="checkbox" name="timeOfDay" value={v} checked={times.includes(v)} onChange={() => toggleTime(v)} />}
              {l}
            </label>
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
        <>
          <Field label="An welchem Tag"><input type="date" name="onceDate" required defaultValue={chore?.onceDate ?? today} /></Field>
          {expeds.length > 0 && (
            <Field label="Expedition (optional)">
              <select name="expeditionId" defaultValue={chore?.expeditionId ?? ""}>
                <option value="">Keine</option>
                {expeds.map((x) => <option key={x.id} value={x.id}>{x.emoji} {x.title}</option>)}
              </select>
            </Field>
          )}
        </>
      ) : (
        <RhythmFields chore={chore} today={today} />
      )}
      <Field label="Geschätzte Zeit" as="div" hint="Optional. Die Summe pro Person und Tag wird in der Aufgabenansicht gezeigt."><MinutesInput name="estimateMinutes" defaultValue={chore?.estimateMinutes ?? null} /></Field>
      {!editing && times.length > 1 ? (
        <Field label="Erinnerung um (optional)" as="div" hint="Je Tageszeit eine eigene Uhrzeit. Nur bei Aufgaben für eine Person.">
          {TIMES.filter(([v]) => times.includes(v)).map(([v, l]) => (
            <label className="row" key={v}><span style={{ minWidth: "7.5rem" }}>{l}</span><input type="time" name={`remindTime_${v}`} aria-label={`Erinnerung ${l}`} /></label>
          ))}
        </Field>
      ) : (
        <Field label="Erinnerung um (optional)" hint="Die Person bekommt zu dieser Uhrzeit eine Meldung, wenn die Aufgabe dann noch offen ist. Nur bei Aufgaben für eine Person."><input type="time" name="remindTime" defaultValue={chore?.remindTime ?? ""} /></Field>
      )}
      <Field label="Punkte" as="div" hint="So viele Punkte gibt es, wenn die Aufgabe erledigt und freigegeben ist."><PointsInput name="points" defaultValue={chore?.points ?? 1} /></Field>
      <label className="check"><input type="checkbox" name="needsApproval" defaultChecked={chore?.needsApproval ?? true} /> Eltern müssen freigeben</label>
    </ActionForm>
  );
}

/** Backlog-Aufgabe: ohne Tag, mit möglichen Personen (die Entscheidung fällt beim Zuweisen). */
export function BacklogForm({ people, chore }: { people: Person[]; chore?: Chore }) {
  const expeds = useExpeditions();
  return (
    <ActionForm
      action={saveBacklogItem}
      submitLabel={chore ? "Speichern" : "Ins Backlog legen"}
      extra={chore && <ActionButton action={() => deleteChore(chore.id)} className="btn danger" confirm="Diese Aufgabe löschen?">Löschen</ActionButton>}
    >
      {chore && <input type="hidden" name="id" value={chore.id} />}
      <Field label="Titel"><input name="title" required defaultValue={chore?.title} /></Field>
      <Field label="Symbol" as="div"><EmojiPicker name="emoji" defaultValue={chore?.emoji ?? "📝"} /></Field>
      {expeds.length > 0 && (
        <Field label="Expedition (optional)">
          <select name="expeditionId" defaultValue={chore?.expeditionId ?? ""}>
            <option value="">Keine</option>
            {expeds.map((x) => <option key={x.id} value={x.id}>{x.emoji} {x.title}</option>)}
          </select>
        </Field>
      )}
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

/** Nur diese Felder gehen an den Browser, nie die ganze Zeile (sie enthält die Hashes von Passwort und PIN). */
export type UserFormData = Pick<User, "id" | "name" | "role" | "colorKey" | "emoji" | "photoName" | "aliases" | "email" | "inSchool" | "birthday">;

export function UserForm({ user, canDelete }: { user?: UserFormData; canDelete?: boolean }) {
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
      {user?.role !== "parent" && user?.role !== "admin" && (
        <label className="check"><input type="checkbox" name="inSchool" defaultChecked={user?.inSchool ?? false} /> Schulkind (Stundenplan und Schultasche anzeigen)</label>
      )}
      <Field label="Geburtsdatum (optional)" hint="Für passende Packlisten, zum Beispiel Windeln oder Kuscheltier. Nur Eltern sehen es, im Kalender erscheint es nicht.">
        <input type="date" name="birthday" min="1900-01-01" defaultValue={user?.birthday ?? ""} />
      </Field>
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
      <Field label="Sortierung" as="div" hint="Bei „Eigene Reihenfolge“ ziehst du die Einträge am Griff ⠿ an die richtige Stelle.">
        <div className="chips">
          {([["new", "Neueste zuerst"], ["alpha", "A–Z"], ["manual", "Eigene Reihenfolge"]] as const).map(([v, l]) => (
            <label className="opt" key={v}><input type="radio" name="sortMode" value={v} defaultChecked={(list?.sortMode ?? "new") === v} />{l}</label>
          ))}
        </div>
      </Field>
      <label className="check"><input type="checkbox" name="hidden" defaultChecked={list?.hidden ?? false} /> 🎁 Versteckte Liste: nur Eltern sehen sie (z. B. Geschenke)</label>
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

/** `free`: Punkte je Person, offene Anfragen schon abgezogen. */
export function RedeemForm({ rewardId, cost, people, free, defaultPerson }: { rewardId: number; cost: number; people: Person[]; free: Record<number, number>; defaultPerson: number | null }) {
  const missing = (id: number) => Math.max(0, cost - (free[id] ?? 0));
  if (people.every((p) => missing(p.id) > 0)) return (
    <>
      <p className="lead">Dafür reichen die Punkte noch bei niemandem.</p>
      <ul className="needlist">{people.map((p) => <li key={p.id}><Avatar p={p} size="sm" /><b>{p.name}</b><span>noch {missing(p.id)}</span></li>)}</ul>
    </>
  );
  return (
    <ActionForm action={(fd) => requestRedemption(rewardId, fd)} submitLabel="Einlösen anfragen">
      <p className="lead">Ein Elternteil bestätigt die Anfrage. Erst dann werden die Punkte abgezogen.</p>
      <Field label="Wer löst ein?" as="div">
        <div className="chips">
          {people.map((p) => (
            <label className={`opt${missing(p.id) ? " off" : ""}`} key={p.id} style={colorVars(p.colorKey)}>
              <input type="radio" name="personId" value={p.id} required disabled={missing(p.id) > 0} defaultChecked={defaultPerson === p.id && !missing(p.id)} />
              <Avatar p={p} size="sm" />
              {p.name}{missing(p.id) > 0 && <small>noch {missing(p.id)}</small>}
            </label>
          ))}
        </div>
      </Field>
    </ActionForm>
  );
}

/** Zentrale Ansicht: Wochenansicht, Feiertage. */
export function ViewSettingsForm({ settings }: { settings: ViewSettings }) {
  const [mode, setMode] = useState(settings.weekMode);
  const [back, setBack] = useState(settings.weekBack);
  return (
    <ActionForm action={saveViewSettings} submitLabel="Speichern">
      <Field label="Wochenansicht im Kalender" as="div" hint="Immer 7 Tage. Rollierend verschiebt sich die Woche mit dem Datum statt bei Montag zu beginnen.">
        <div className="chips">
          <label className="opt"><input type="radio" name="weekMode" value="calendar" checked={mode === "calendar"} onChange={() => setMode("calendar")} />Montag bis Sonntag</label>
          <label className="opt"><input type="radio" name="weekMode" value="rolling" checked={mode === "rolling"} onChange={() => setMode("rolling")} />Rollierend</label>
        </div>
      </Field>
      {mode === "rolling" && (
        <Field label="Rollierend: Tage vor und nach heute" as="div" hint="Der Regler bestimmt, wie viele vergangene Tage links von heute stehen. Die übrigen Tage der 7 liegen nach heute.">
          <input type="range" name="weekBack" min={0} max={6} step={1} value={back} onChange={(e) => setBack(Number(e.target.value))} aria-label="Tage vor heute" aria-valuetext={`${back} Tage zurück, ${6 - back} Tage voraus`} />
          <div className="rollprev" aria-hidden>
            {Array.from({ length: 7 }, (_, i) => (
              <span key={i} className={i < back ? "past" : i === back ? "now" : ""}>{i === back ? "heute" : i < back ? `−${back - i}` : `+${i - back}`}</span>
            ))}
          </div>
          <b>{back === 0 ? "Ab heute" : `${back} ${back === 1 ? "Tag" : "Tage"} zurück`} · heute · {6 - back} {6 - back === 1 ? "Tag" : "Tage"} voraus</b>
        </Field>
      )}
      <Field label="Bundesland für Feiertage und Schulferien">
        <select name="state" defaultValue={settings.state}>
          {Object.entries(STATES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </Field>
      <label className="check"><input type="checkbox" name="showHolidays" defaultChecked={settings.showHolidays} /> Feiertage im Kalender anzeigen</label>
      <label className="check"><input type="checkbox" name="showSchoolHolidays" defaultChecked={settings.showSchoolHolidays} /> Schulferien des Bundeslands anzeigen</label>
      <small className="hint">Die Ferientermine kommen von openholidaysapi.org und werden auf dem Server gespeichert. Ohne schulpflichtige Kinder einfach ausschalten.</small>
    </ActionForm>
  );
}

/** Eine Stunde im Stundenplan. Mehrere Wochentage auf einmal wählbar. */
export function LessonForm({ people, lesson, personId, weekday }: { people: Person[]; lesson?: Lesson; personId?: number; weekday?: number }) {
  return (
    <ActionForm
      action={saveLesson}
      submitLabel={lesson ? "Speichern" : "Stunde anlegen"}
      extra={lesson && <ActionButton action={() => deleteLesson(lesson.id)} className="btn danger" confirm="Diese Stunde löschen?">Löschen</ActionButton>}
    >
      {lesson && <input type="hidden" name="id" value={lesson.id} />}
      <Field label="Wer" as="div"><PersonPicker name="personId" people={people} defaultValue={String(lesson?.personId ?? personId ?? "")} /></Field>
      <Field label="Fach oder Titel"><input name="subject" required defaultValue={lesson?.subject} placeholder="z. B. Mathe" /></Field>
      <Field label="Symbol" as="div"><EmojiPicker name="emoji" defaultValue={lesson?.emoji ?? "📚"} /></Field>
      <Field label="Wochentage" as="div" hint="Mehrere möglich, die Stunde wird für jeden Tag angelegt.">
        <div className="chips">
          {DAY_SHORT.slice(0, 7).map((d, i) => (
            <label className="opt" key={d}><input type="checkbox" name="day" value={i + 1} defaultChecked={lesson ? lesson.weekday === i + 1 : weekday === i + 1} />{d}</label>
          ))}
        </div>
      </Field>
      <div className="row">
        <Field label="Beginn"><input type="time" name="startTime" required defaultValue={lesson?.startTime ?? "08:00"} /></Field>
        <Field label="Ende"><input type="time" name="endTime" required defaultValue={lesson?.endTime ?? "08:45"} /></Field>
      </div>
      <Field label="Raum (optional)"><input name="room" defaultValue={lesson?.room ?? ""} /></Field>
      <Field label="Notiz (optional)"><input name="note" defaultValue={lesson?.note ?? ""} /></Field>
      <Field label="Mitnehmen (optional)" hint="Durch Komma trennen, z. B. Sportbeutel, Flöte. Erscheint morgens in der Schultasche-Liste."><input name="bring" defaultValue={lesson?.bring ?? ""} placeholder="Sportbeutel, Trinkflasche" /></Field>
    </ActionForm>
  );
}

/** Morgenansicht: Zeiten und Ort für das Wetter. */
export function MorningSettingsForm({ settings }: { settings: MorningSettings }) {
  const [q, setQ] = useState(settings.placeName);
  const [pick, setPick] = useState<{ lat: string; lon: string }>({ lat: settings.lat !== null ? String(settings.lat) : "", lon: settings.lon !== null ? String(settings.lon) : "" });
  const [found, setFound] = useState<{ name: string; detail: string; lat: number; lon: number }[]>([]);
  const [msg, setMsg] = useState("");
  async function search() {
    setMsg("");
    const r = await findPlaces(q);
    if ("error" in r) { setMsg(r.error); setFound([]); return; }
    setFound(r.places); if (!r.places.length) setMsg("Nichts gefunden.");
  }
  return (
    <ActionForm action={saveMorningSettings} submitLabel="Speichern">
      <label className="check"><input type="checkbox" name="on" defaultChecked={settings.on} /> Morgenansicht automatisch zeigen (nur am Wanddisplay)</label>
      <div className="row">
        <Field label="Beginn"><input type="time" name="start" required defaultValue={settings.start} /></Field>
        <Field label="Ende"><input type="time" name="end" required defaultValue={settings.end} /></Field>
      </div>
      <label className="check"><input type="checkbox" name="weekend" defaultChecked={settings.weekend} /> Auch am Wochenende</label>
      <Field label="Ort für das Wetter" as="div" hint="Gilt für die Kopfzeile und die Morgenansicht. Zuerst suchen, dann in der Liste auswählen. Leer lassen für kein Wetter.">
        <div style={{ display: "flex", gap: ".5rem" }}>
          <input name="place" value={q} onChange={(e) => { setQ(e.target.value); if (!e.target.value) setPick({ lat: "", lon: "" }); }} placeholder="z. B. Kiel" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); search(); } }} />
          <button type="button" className="btn" onClick={search}>Suchen</button>
        </div>
        <input type="hidden" name="lat" value={pick.lat} /><input type="hidden" name="lon" value={pick.lon} />
        {msg && <small className="err">{msg}</small>}
        {found.length > 0 && (
          <div className="chips">
            {found.map((p, i) => (
              <button type="button" key={i} className="opt" onClick={() => { setQ(p.name); setPick({ lat: String(p.lat), lon: String(p.lon) }); setFound([]); }}>{p.name}{p.detail ? `, ${p.detail}` : ""}</button>
            ))}
          </div>
        )}
        {pick.lat && <small className="hint">Gewählt: {q} ({Number(pick.lat).toFixed(2)}, {Number(pick.lon).toFixed(2)})</small>}
      </Field>
    </ActionForm>
  );
}

/** Fotorahmen und Ruhemodus. */
export function BoardSettingsForm({ settings }: { settings: BoardSettings }) {
  return (
    <ActionForm action={saveBoardSettings} submitLabel="Speichern">
      <label className="check"><input type="checkbox" name="on" defaultChecked={settings.on} /> Familien-Tafel als Startansicht am Wanddisplay</label>
      <Field label="Zurück zur Tafel nach (Minuten ohne Berührung, 0 = nie)"><input type="number" name="backMin" min={0} max={60} defaultValue={settings.backMin} /></Field>
      <div className="row">
        <Field label="Mit Fotorahmen: Fotos (Sekunden)"><input type="number" name="photoSec" min={10} max={600} defaultValue={settings.photoSec} /></Field>
        <Field label="dann Tafel (Sekunden)"><input type="number" name="boardSec" min={10} max={600} defaultValue={settings.boardSec} /></Field>
      </div>
      <small className="hint">Ist der Fotorahmen eingeschaltet, wechseln sich nach dessen Ruhezeit Fotos und Tafel ab. Morgenansicht und Ruhemodus haben Vorrang.</small>
    </ActionForm>
  );
}

export function FrameSettingsForm({ settings, immich }: { settings: FrameSettings; immich: boolean }) {
  const [source, setSource] = useState(settings.source);
  return (
    <ActionForm action={saveFrameSettings} submitLabel="Speichern">
      <label className="check"><input type="checkbox" name="frameOn" defaultChecked={settings.frameOn} /> Fotorahmen am Wanddisplay zeigen, wenn niemand es benutzt</label>
      <Field label="Woher kommen die Fotos?">
        <select name="source" value={source} onChange={(e) => setSource(e.target.value as FrameSettings["source"])}>
          <option value="upload">Hochgeladene Fotos</option>
          <option value="folder">Bilderordner (z. B. Netzwerkordner)</option>
          <option value="immich" disabled={!immich}>{immich ? "Immich" : "Immich (zuerst unter „Verbindungen“ einrichten)"}</option>
        </select>
      </Field>
      <div hidden={source !== "folder"}>
        <Field label="Unterordner im Bilderordner (optional)"><input name="folder" defaultValue={settings.folder} placeholder="z. B. Familie/2025" maxLength={200} /></Field>
        <small className="hint">Nur der Teil innerhalb des Bilderordners, nicht der ganze Pfad auf dem Server. Leer lassen für alle Bilder.</small>
      </div>
      {source === "immich" && <p className="hint">Welche Fotos gezeigt werden, wählst du nach dem Speichern über „Fotos“ aus.</p>}
      <div className="row">
        <Field label="Nach (Minuten)"><input type="number" name="idleMin" min={1} max={120} defaultValue={settings.idleMin} /></Field>
        <Field label="Foto wechselt alle (Sekunden)"><input type="number" name="seconds" min={5} max={300} defaultValue={settings.seconds} /></Field>
      </div>
      <label className="check"><input type="checkbox" name="sleepOn" defaultChecked={settings.sleepOn} /> Ruhemodus in der Nacht</label>
      <div className="row">
        <Field label="Von"><input type="time" name="sleepStart" required defaultValue={settings.sleepStart} /></Field>
        <Field label="Bis"><input type="time" name="sleepEnd" required defaultValue={settings.sleepEnd} /></Field>
      </div>
      <Field label="Bildschirm im Ruhemodus">
        <select name="sleepMode" defaultValue={settings.sleepMode}>
          <option value="clock">Schwarz mit dunkler Uhr (wandert, schont das Display)</option>
          <option value="black">Ganz schwarz</option>
        </select>
      </Field>
      <small className="hint">Eine Berührung weckt das Display für 2 Minuten. Vorrang: Morgenansicht, dann Ruhemodus, dann Fotorahmen. In der Morgenansicht bleibt das Display immer an, außer Home Assistant schaltet die Ruhe ein (siehe Anleitung). Der Browser kann die Hintergrundbeleuchtung nicht ausschalten, siehe README.</small>
    </ActionForm>
  );
}

/** Fotos hochladen (jedes einzeln, damit große Bilder nicht an der Größenbegrenzung scheitern) und löschen. */
export function FramePhotos({ photos, folderMode }: { photos: { id: number; image: string }[]; folderMode?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [errs, setErrs] = useState<string[]>([]);
  async function upload(list: FileList | null) {
    const files = list ? Array.from(list) : [];
    if (!files.length) return;
    const bad: string[] = [];
    for (let i = 0; i < files.length; i++) {
      setBusy(`Lade ${i + 1} von ${files.length} hoch …`);
      const fd = new FormData(); fd.set("photo", files[i]);
      try { const r = await addFramePhoto(fd); if ("error" in r) bad.push(r.error); } catch { bad.push(`„${files[i].name.slice(0, 40)}“: Hochladen fehlgeschlagen.`); }
    }
    setBusy(""); setErrs(bad); router.refresh();
  }
  return (
    <div>
      {folderMode && <p className="hint">Zurzeit werden die Bilder aus dem Bilderordner gezeigt. Die hier hochgeladenen Fotos werden erst wieder verwendet, wenn du die Quelle unter „Ändern“ umstellst.</p>}
      <label className="btn primary" style={{ display: "inline-block", cursor: "pointer" }}>
        Fotos auswählen
        <input type="file" accept="image/*" multiple hidden disabled={!!busy} onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
      </label>
      {busy && <p className="hint">{busy}</p>}
      {errs.map((e, i) => <p key={i} className="err">{e}</p>)}
      <p className="hint">Die Fotos werden auf dem Server verkleinert, Ortsangaben und andere Bildinformationen werden entfernt. Sie sind nur nach der Anmeldung sichtbar.</p>
      {photos.length === 0 ? <p className="hint">Noch keine Fotos.</p> : (
        <div className="photogrid">
          {photos.map((p) => (
            <div className="ph" key={p.id}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/img/${p.image}`} alt="" loading="lazy" />
              <ActionButton action={() => deleteFramePhoto(p.id)} className="" confirm="Dieses Foto löschen?">×</ActionButton>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
