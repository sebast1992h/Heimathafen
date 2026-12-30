"use client";
import { useState, type ReactNode } from "react";
import { deleteChore, returnToBacklog, saveChore } from "@/app/actions";
import type { Chore } from "@/db/schema";
import { colorVars } from "@/lib/colors";
import { DAY_SHORT, isoWeekday } from "@/lib/dates";
import { KINDS } from "@/lib/pet-core";
import { isRhythm } from "@/lib/rules";
import type { Person } from "@/lib/types";
import { ActionButton, ActionForm } from "./ActionForm";
import { Avatar } from "./Avatar";
import { Field } from "./Forms";
import { useCategories, useExpeditions, usePets } from "./PetsContext";
import { EmojiPicker, MinutesInput, PointsInput } from "./Pickers";
import { RhythmFields } from "./RhythmFields";

type TimeKey = "morning" | "day" | "evening";
export type ChoreFormProps = { people: Person[]; chore?: Chore; today: string; defaultAssignee?: number | null; defaultTimeOfDay?: TimeKey; defaultCategory?: number | null };

const TIMES = [["morning", "☀️ Morgens", "morgens"], ["day", "📋 Tagsüber", "tagsüber"], ["evening", "🌙 Abends", "abends"]] as const;
const SUGGESTIONS = [["🗑️", "Müll rausbringen"], ["🍽️", "Tisch decken"], ["🧸", "Zimmer aufräumen"], ["🌷", "Blumen gießen"], ["🧹", "Saugen"]] as const;
const STEPS = ["Was ist zu tun?", "Wer macht das?", "Wann?"];
type Kind = "daily" | "weekly" | "once" | "other";

/** Neue Aufgabe in drei Schritten, vorhandene (und Kopien) auf einer Seite. */
export function ChoreForm(props: ChoreFormProps) {
  const [copy, setCopy] = useState(false);
  return <ChoreFormInner key={copy ? "copy" : "edit"} {...props} asCopy={copy} onCopy={() => setCopy(true)} />;
}

function ChoreFormInner({ people, chore, today, defaultAssignee, defaultTimeOfDay, defaultCategory, asCopy, onCopy }: ChoreFormProps & { asCopy: boolean; onCopy: () => void }) {
  const pets = usePets();
  const expeds = useExpeditions();
  const categories = useCategories();
  const editing = !!chore && !asCopy;
  const wizard = !chore;
  const [step, setStep] = useState(0);
  const [title, setTitle] = useState(chore?.title ?? "");
  const [emoji, setEmoji] = useState(chore?.emoji ?? "🧹");
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [category, setCategory] = useState(String((chore ? chore.categoryId : defaultCategory) ?? ""));
  const [newCategory, setNewCategory] = useState(false);
  // Ausgewählte Personen in der Reihenfolge des Antippens (das ist beim Abwechseln die Reihenfolge); leer = „Allgemein“
  const [who, setWho] = useState<number[]>(() => {
    const rot = (chore?.rotateIds ?? "").split(",").map(Number).filter((n) => people.some((p) => p.id === n));
    const one = chore ? chore.assigneeId : defaultAssignee;
    return rot.length ? rot : one ? [one] : [];
  });
  const [mode, setMode] = useState<"each" | "turn">("each");
  const [kind, setKind] = useState<Kind>(!chore ? "daily" : chore.onceDate ? "once" : isRhythm(chore) ? "other" : chore.days ? "weekly" : "daily");
  const [days, setDays] = useState<string[]>(() => (chore?.days ? chore.days.split(",") : [String(isoWeekday(today))]));
  const [onceDate, setOnceDate] = useState(chore?.onceDate ?? today);
  const [times, setTimes] = useState<TimeKey[]>(() => [chore?.timeOfDay ?? defaultTimeOfDay].filter((t) => t !== undefined)); // nichts gewählt = Tagsüber
  const [points, setPoints] = useState(chore?.points ?? 1);
  const [approval, setApproval] = useState(chore?.needsApproval ?? true);
  const [remind, setRemind] = useState(chore?.remindTime ?? "");
  const [minutes, setMinutes] = useState(chore?.estimateMinutes ?? null);
  const [petId, setPetId] = useState(String(chore?.petId ?? ""));

  const once = kind === "once";
  const turn = !once && who.length > 1 && (editing || mode === "turn");
  const people1 = editing && !turn ? who.slice(-1) : who; // einmalig bearbeiten: nur eine Person
  const count = editing ? 1 : (turn ? 1 : Math.max(1, who.length)) * Math.max(1, times.length);
  const nameOf = (id: number) => people.find((p) => p.id === id)?.name ?? "";
  const toggleWho = (id: number) => setWho((cur) => {
    if (editing && once) return [id];
    return cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
  });
  const toggleTime = (t: TimeKey) => setTimes((cur) => (editing ? [t] : cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]));
  const timeText = times.length ? TIMES.filter(([v]) => times.includes(v)).map((t) => t[2]).join(", ") : "tagsüber";

  // ---- Felder ----
  const what = (
    <>
      <div className="field">
        <span className="lbl">Titel und Symbol</span>
        <div className="titlerow">
          <button type="button" className="emobtn" aria-label="Symbol wählen" aria-expanded={emojiOpen} onClick={() => setEmojiOpen(!emojiOpen)}>{emoji}</button>
          <input name="title" required value={title} aria-label="Titel" placeholder="z. B. Müll rausbringen" onChange={(e) => setTitle(e.target.value)} />
        </div>
        <input type="hidden" name="emoji" value={emoji} />
        {emojiOpen && <EmojiPicker inline name="emojiPick" defaultValue={emoji} onPick={(e) => { setEmoji(e); setEmojiOpen(false); }} />}
      </div>
      {wizard && !title && (
        <Field label="Vorschläge" as="div">
          <div className="chips">
            {SUGGESTIONS.map(([e, t]) => <button type="button" key={t} className="opt" onClick={() => { setTitle(t); setEmoji(e); }}>{e} {t}</button>)}
          </div>
        </Field>
      )}
    </>
  );
  const categoryField = (
    <Field label="Kategorie" as="div">
      <div className="chips">
        {[{ id: "", name: "Ohne", emoji: "" }, ...categories.map((c) => ({ ...c, id: String(c.id) }))].map((c) => (
          <label className="opt" key={c.id}>
            <input type="radio" name="categoryId" value={c.id} checked={!newCategory && category === c.id} onChange={() => { setCategory(c.id); setNewCategory(false); }} />
            {c.emoji} {c.name}
          </label>
        ))}
        <button type="button" className={`opt${newCategory ? " on" : ""}`} onClick={() => setNewCategory(!newCategory)}>+ Neu</button>
      </div>
      {newCategory && <input name="newCategory" maxLength={30} placeholder="Name der Kategorie" aria-label="Neue Kategorie" />}
    </Field>
  );
  const whoField = (
    <Field label="Wer" as="div">
      <div className="chips">
        <button type="button" className={`opt whoall${who.length ? "" : " on"}`} aria-pressed={!who.length} onClick={() => setWho([])}>
          <Avatar p={{ name: "F", colorKey: "grey", emoji: "👪" }} size="sm" />Allgemein
        </button>
        {people.map((p) => {
          const n = people1.indexOf(p.id);
          return (
            <button type="button" key={p.id} className={`opt whop${n >= 0 ? " on" : ""}`} style={colorVars(p.colorKey)} aria-pressed={n >= 0} onClick={() => toggleWho(p.id)}>
              <Avatar p={p} size="sm" />{p.name}{turn && n >= 0 && <b className="turnno">{n + 1}</b>}
            </button>
          );
        })}
      </div>
      {!editing && who.length > 1 && !once && (
        <div className="chips">
          {([["each", "Jeder für sich"], ["turn", "Abwechselnd"]] as const).map(([v, l]) => (
            <button type="button" key={v} className={`opt${mode === v ? " on" : ""}`} aria-pressed={mode === v} onClick={() => setMode(v)}>{l}</button>
          ))}
        </div>
      )}
      {turn ? (
        <p className="turnbox"><b>{who.map((id, i) => `${i + 1}. ${nameOf(id)}`).join(" → ")}</b><span>Die nächste Person ist erst dran, wenn die Aufgabe erledigt ist. Wer abwesend ist, wird übersprungen.</span></p>
      ) : !editing && who.length > 1 ? (
        <small className="hint">Jede Person bekommt eine eigene Aufgabe.{once ? " Einmalige Aufgaben wechseln nicht ab." : ""}</small>
      ) : wizard ? (
        <small className="hint">Zum Abwechseln mindestens zwei Personen antippen, in der gewünschten Reihenfolge.</small>
      ) : null}
      {(turn ? who : people1).map((id) => <input key={id} type="hidden" name={turn ? "rotate" : "assigneeId"} value={id} />)}
    </Field>
  );
  const whenField = (
    <>
      <Field label="Wie oft" as="div">
        <div className="chips">
          {([["daily", "Täglich"], ["weekly", "Wöchentlich"], ["once", "Einmalig"], ["other", "Andere …"]] as const).map(([v, l]) => (
            <label className="opt" key={v}><input type="radio" name="kind" checked={kind === v} onChange={() => setKind(v)} />{l}</label>
          ))}
        </div>
      </Field>
      <input type="hidden" name="recurrence" value={once ? "once" : "repeat"} />
      {(kind === "daily" || kind === "weekly") && <input type="hidden" name="rhythm" value="w1" />}
      {kind === "weekly" && (
        <Field label="An welchen Tagen" as="div">
          <div className="chips days">
            {DAY_SHORT.map((d, i) => (
              <label className="opt" key={d}>
                <input type="checkbox" name="day" value={i + 1} checked={days.includes(String(i + 1))} onChange={(e) => setDays((cur) => (e.target.checked ? [...cur, String(i + 1)] : cur.length > 1 ? cur.filter((x) => x !== String(i + 1)) : cur))} />{d}
              </label>
            ))}
          </div>
        </Field>
      )}
      {kind === "other" && <RhythmFields chore={chore} today={today} />}
      {once && (
        <>
          <Field label="An welchem Tag"><input type="date" name="onceDate" required value={onceDate} onChange={(e) => setOnceDate(e.target.value)} /></Field>
          {expeds.length > 0 && (
            <Field label="Expedition (optional)">
              <select name="expeditionId" defaultValue={chore?.expeditionId ?? ""}>
                <option value="">Keine</option>
                {expeds.map((x) => <option key={x.id} value={x.id}>{x.emoji} {x.title}</option>)}
              </select>
            </Field>
          )}
        </>
      )}
    </>
  );
  const timeField = (
    <div className="chips">
      {TIMES.map(([v, l]) => (
        <label className="opt" key={v}><input type={editing ? "radio" : "checkbox"} name="timeOfDay" value={v} checked={editing ? (times[0] ?? "day") === v : times.includes(v)} onChange={() => toggleTime(v)} />{l}</label>
      ))}
    </div>
  );
  const approvalField = <label className="check"><input type="checkbox" name="needsApproval" checked={approval} onChange={(e) => setApproval(e.target.checked)} /> Eltern müssen freigeben</label>;
  const remindField = !editing && times.length > 1 ? (
    <>
      {TIMES.filter(([v]) => times.includes(v)).map(([v, l]) => (
        <label className="row" key={v}><span style={{ minWidth: "7.5rem" }}>{l}</span><input type="time" name={`remindTime_${v}`} aria-label={`Erinnerung ${l}`} /></label>
      ))}
      <small className="hint">Je Tageszeit eine eigene Uhrzeit. Nur bei Aufgaben für eine Person.</small>
    </>
  ) : (
    <>
      <input type="time" name="remindTime" value={remind} onChange={(e) => setRemind(e.target.value)} aria-label="Erinnerung um" />
      <small className="hint">Meldung an die Person, die dran ist, wenn die Aufgabe dann noch offen ist.</small>
    </>
  );
  const petFields = (
    <>
      <select name="petId" value={petId} onChange={(e) => setPetId(e.target.value)} aria-label="Haustier">
        <option value="">Kein Tier</option>
        {pets.map((p) => <option key={p.id} value={p.id}>{p.emoji} {p.name}</option>)}
      </select>
      <select name="petKind" defaultValue={chore?.petKind ?? ""} aria-label="Pflegeart" hidden={!petId}>
        <option value="">Keine Pflegeart</option>
        {Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v.emoji} {v.label}</option>)}
      </select>
    </>
  );

  const extras: { key: string; label: string; value: string; body: ReactNode }[] = [
    { key: "time", label: "Tageszeit", value: timeText, body: timeField },
    { key: "points", label: "Punkte", value: String(points), body: <PointsInput name="points" defaultValue={points} onChange={setPoints} /> },
    { key: "approval", label: "Freigabe", value: approval ? "ja" : "nein", body: approvalField },
    { key: "remind", label: "Erinnerung", value: !editing && times.length > 1 ? "je Tageszeit" : remind || "aus", body: remindField },
    { key: "minutes", label: "Geschätzte Zeit", value: minutes ? `${minutes} Min` : "offen", body: <MinutesInput name="estimateMinutes" defaultValue={minutes} onChange={setMinutes} /> },
    ...(pets.length ? [{ key: "pet", label: "Haustier", value: pets.find((p) => String(p.id) === petId)?.name ?? "keins", body: petFields }] : []),
  ];
  const summary = [`★ ${points}`, approval ? "mit Freigabe" : "ohne Freigabe", timeText].join(" · ");

  return (
    <ActionForm
      action={saveChore}
      submitLabel={wizard && step < 2 ? "Weiter" : editing ? "Speichern" : count > 1 ? `${count} Aufgaben anlegen` : asCopy ? "Kopie anlegen" : "Aufgabe anlegen"}
      onNext={wizard && step < 2 ? () => setStep(step + 1) : undefined}
      extra={editing && chore ? (
        <>
          <button type="button" className="btn" onClick={onCopy}>Duplizieren</button>
          <ActionButton action={() => deleteChore(chore.id)} className="btn danger" confirm={chore.onceDate ? "Diese Aufgabe löschen?" : `„${chore.title}“ für alle Tage löschen?`}>Löschen</ActionButton>
          {chore.onceDate && <ActionButton action={() => returnToBacklog(chore.id)} className="btn">Zurück ins Backlog</ActionButton>}
        </>
      ) : wizard && step > 0 && <button type="button" className="btn" onClick={() => setStep(step - 1)}>Zurück</button>}
    >
      {editing && chore && <input type="hidden" name="id" value={chore.id} />}
      {wizard ? (
        <>
          <div className="steps" role="group" aria-label={`Schritt ${step + 1} von 3`}>{STEPS.map((s, i) => <i key={s} className={i <= step ? "on" : ""} />)}</div>
          <h3 className="stepq">{STEPS[step]}</h3>
          <div hidden={step !== 0}>{what}{categoryField}</div>
          <div hidden={step !== 1}>{whoField}</div>
          <div hidden={step !== 2}>
            {whenField}
            <span className="lbl">Nach Bedarf</span>
            <div className="extras">
              {extras.map((x) => (
                <details key={x.key} onInvalidCapture={(e) => { e.currentTarget.open = true; }}>
                  <summary><b>{x.label}</b><span>{x.value}</span></summary>
                  <div>{x.body}</div>
                </details>
              ))}
            </div>
          </div>
        </>
      ) : (
        <>
          {asCopy && <p className="hint" style={{ marginTop: 0 }}>Kopie von „{chore?.title}“. Ändere bei Bedarf Person, Tag oder Zeit.</p>}
          {editing && !chore?.onceDate && <p className="hint" style={{ marginTop: 0 }}>Änderungen gelten für alle Tage, an denen die Aufgabe ansteht.</p>}
          {what}{whoField}{whenField}{categoryField}
          <details className="more-opts" onInvalidCapture={(e) => { e.currentTarget.open = true; }}>
            <summary><b>Weitere Optionen</b><span>{summary}</span></summary>
            {extras.map((x) => <Field key={x.key} label={x.label} as="div">{x.body}</Field>)}
          </details>
        </>
      )}
    </ActionForm>
  );
}
