"use client";
import { useState } from "react";
import { deleteRule, saveRule } from "@/app/rule-actions";
import { ActionButton, ActionForm } from "./ActionForm";
import { Field } from "./Forms";
import { EmojiPicker, PersonPicker } from "./Pickers";
import { COLOR_KEYS, PALETTE, colorVars } from "@/lib/colors";
import { fmtDM } from "@/lib/dates";
import { idList, matches } from "@/lib/rule-core";
import type { EventRule, RuleTask } from "@/db/schema";
import type { Person } from "@/lib/types";

/** Vorbelegung für neue Regeln (Beispiele, „Regel für solche Termine“). */
export type RulePreset = Partial<Omit<EventRule, "id" | "familyId">>;
export type Upcoming = { title: string; date: string; personIds: number[] };
type Draft = Omit<RuleTask, "id"> & { id?: number };
const NEW: Draft = { title: "", after: false, days: 1, time: "evening", assigneeId: null, points: 0, approval: false };
const REMIND: [string, string][] = [["", "Keine"], ["0", "Zum Beginn"], ["15", "15 Minuten vorher"], ["30", "30 Minuten vorher"], ["60", "1 Stunde vorher"], ["120", "2 Stunden vorher"], ["1440", "1 Tag vorher"]];

export function RuleForm({ rule, preset, people, upcoming }: { rule?: EventRule; preset?: RulePreset; people: Person[]; upcoming: Upcoming[] }) {
  const d: RulePreset = rule ?? preset ?? {};
  const [words, setWords] = useState(d.keywords ?? "");
  const [partial, setPartial] = useState(d.partial ?? false);
  const [only, setOnly] = useState(idList(d.onlyPersons));
  const [tasks, setTasks] = useState<Draft[]>(d.tasks ?? []);
  const [remind, setRemind] = useState(d.remindMin == null ? "" : String(d.remindMin));
  const edit = (i: number, patch: Partial<Draft>) => setTasks((list) => list.map((t, k) => (k === i ? { ...t, ...patch } : t)));
  const found = upcoming.filter((u) => matches(words, [u.title], partial) && (!only.length || u.personIds.some((p) => only.includes(p))));
  const titles = [...new Map(found.map((u) => [u.title, u])).values()];
  return (
    <ActionForm action={saveRule} submitLabel={rule ? "Speichern" : "Regel anlegen"}
      extra={rule && <ActionButton action={() => deleteRule(rule.id)} className="btn danger" confirm="Regel löschen? Offene Aufgaben daraus verschwinden.">Löschen</ActionButton>}>
      {rule && <input type="hidden" name="id" value={rule.id} />}
      <input type="hidden" name="tasks" value={JSON.stringify(tasks)} />
      <Field label="Stichwörter im Titel" hint="Mehrere mit Komma trennen."><input name="keywords" required value={words} onChange={(e) => setWords(e.target.value)} placeholder="Büro, Office" /></Field>
      <label className="check"><input type="checkbox" name="partial" checked={partial} onChange={(e) => setPartial(e.target.checked)} /> Auch als Wortteil („Büro“ trifft „Bürotag“)</label>
      {words.trim() && (
        <p className="hint rulehits">
          {titles.length === 0 ? "Trifft in den nächsten 60 Tagen keinen Termin." : `Trifft ${titles.length} ${titles.length === 1 ? "Termin" : "Termine"}: ${titles.slice(0, 4).map((u) => `${u.title} (${fmtDM(u.date)})`).join(", ")}${titles.length > 4 ? " …" : ""}`}
        </p>
      )}
      <Field label="Gilt nur für" as="div" hint="Nichts angekreuzt: für alle Termine.">
        <div className="chips">
          {people.map((p) => (
            <label className="opt" key={p.id} style={colorVars(p.colorKey)}>
              <input type="checkbox" name="only" value={p.id} checked={only.includes(p.id)} onChange={(e) => setOnly((l) => (e.target.checked ? [...l, p.id] : l.filter((x) => x !== p.id)))} />{p.name}
            </label>
          ))}
        </div>
      </Field>

      <h3 className="h3">Anzeige</h3>
      <label className="check"><input type="checkbox" name="hideEvent" defaultChecked={d.hideEvent ?? false} /> Termin nicht anzeigen</label>
      <Field label="Symbol im Kalender" as="div"><EmojiPicker name="emoji" defaultValue={d.emoji ?? ""} allowNone noneText="–" first={["🏢", "💻", "🏊", "⚽", "🎒", "🗑️", "🎂", "🦷", "🎹", "🚗", "✈️"]} /></Field>
      <Field label="Hervorhebung" as="div">
        <div className="chips">
          <label className="opt"><input type="radio" name="colorKey" value="" defaultChecked={!d.colorKey} />Keine</label>
          {COLOR_KEYS.map((k) => (
            <label className="swatch" key={k} title={PALETTE[k].label} style={colorVars(k)}><input type="radio" name="colorKey" value={k} aria-label={PALETTE[k].label} defaultChecked={d.colorKey === k} /><span /></label>
          ))}
        </div>
      </Field>
      <Field label="Tageshinweis" hint="Steht am Termintag mit Uhrzeit auf Tafel und Morgenansicht, z. B. „im Büro“."><input name="hint" defaultValue={d.hint ?? ""} maxLength={60} /></Field>
      {!only.length && <Field label="Person, wenn der Termin keine hat" as="div"><PersonPicker name="personId" people={people} defaultValue={String(d.personId ?? "")} noneLabel="Niemand" /></Field>}
      <label className="check"><input type="checkbox" name="noSchool" defaultChecked={d.noSchool ?? false} /> Kein Unterricht oder Kita zu (Stundenplan und Schultasche entfallen)</label>

      <h3 className="h3">Aufgaben</h3>
      {tasks.map((t, i) => (
        <fieldset className="ruletask" key={t.id ?? `n${i}`}>
          <Field label="Was ist zu tun?"><input required value={t.title} onChange={(e) => edit(i, { title: e.target.value })} maxLength={100} placeholder="Schwimmsachen einpacken" /></Field>
          <div className="row">
            <Field label="Wann">
              <select value={t.after ? "after" : "before"} onChange={(e) => edit(i, { after: e.target.value === "after" })}><option value="before">davor</option><option value="after">danach</option></select>
            </Field>
            <Field label="Tage"><input type="number" min={0} max={14} value={t.days} onChange={(e) => edit(i, { days: Number(e.target.value) })} /></Field>
            <Field label="Tageszeit">
              <select value={t.time} onChange={(e) => edit(i, { time: e.target.value as Draft["time"] })}><option value="morning">morgens</option><option value="day">tagsüber</option><option value="evening">abends</option></select>
            </Field>
          </div>
          <p className="hint">0 Tage = am Termintag. {t.after ? "Bleibt überfällig stehen, bis sie abgehakt ist." : "Verschwindet, wenn der Termin vorbei ist."}</p>
          <div className="row">
            <Field label="Wer?">
              <select value={t.assigneeId ?? ""} onChange={(e) => edit(i, { assigneeId: Number(e.target.value) || null })}><option value="">Person des Termins</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
            </Field>
            <Field label="Schätze"><input type="number" min={0} max={100} value={t.points} onChange={(e) => edit(i, { points: Number(e.target.value) })} /></Field>
          </div>
          <label className="check"><input type="checkbox" checked={t.approval} onChange={(e) => edit(i, { approval: e.target.checked })} /> Eltern müssen freigeben</label>
          <button type="button" className="btn small" onClick={() => setTasks((l) => l.filter((_, k) => k !== i))}>Aufgabe entfernen</button>
        </fieldset>
      ))}
      {tasks.length < 8 && <p><button type="button" className="btn small" onClick={() => setTasks((l) => [...l, { ...NEW }])}>+ Aufgabe</button></p>}

      <h3 className="h3">Erinnerung aufs Handy</h3>
      <Field label="Wann" hint="Nur für Termine mit Uhrzeit. Das Gerät braucht aktivierte Mitteilungen.">
        <select name="remindMin" value={remind} onChange={(e) => setRemind(e.target.value)}>{REMIND.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      </Field>
      {remind !== "" && (
        <Field label="Wer bekommt sie?">
          <select name="remindWho" defaultValue={d.remindWho ?? "event"}>
            <option value="event">Person des Termins, sonst die Eltern</option><option value="parents">Alle Eltern</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
      )}
    </ActionForm>
  );
}
