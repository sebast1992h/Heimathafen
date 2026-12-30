"use client";
import { useState } from "react";
import { deleteRule, saveRule } from "@/app/rule-actions";
import { ActionButton, ActionForm } from "./ActionForm";
import { Field } from "./Forms";
import { EmojiPicker, PersonPicker } from "./Pickers";
import { COLOR_KEYS, PALETTE, colorVars } from "@/lib/colors";
import { fmtDM } from "@/lib/dates";
import { matches } from "@/lib/rule-core";
import type { EventRule } from "@/db/schema";
import type { Person } from "@/lib/types";

export function RuleForm({ rule, people, upcoming }: { rule?: EventRule; people: Person[]; upcoming: { title: string; date: string }[] }) {
  const [words, setWords] = useState(rule?.keywords ?? "");
  const [pack, setPack] = useState(rule?.packTitle ?? "");
  const found = upcoming.filter((u) => matches(words, u.title));
  return (
    <ActionForm action={saveRule} submitLabel={rule ? "Speichern" : "Regel anlegen"}
      extra={rule && <ActionButton action={() => deleteRule(rule.id)} className="btn danger" confirm="Regel löschen? Offene Pack-Aufgaben daraus verschwinden.">Löschen</ActionButton>}>
      {rule && <input type="hidden" name="id" value={rule.id} />}
      <Field label="Stichwörter im Titel" hint="Mehrere mit Komma trennen. Es zählen nur ganze Wörter."><input name="keywords" required value={words} onChange={(e) => setWords(e.target.value)} placeholder="Büro, Office" /></Field>
      {words.trim() && (
        <p className="hint rulehits">
          {found.length === 0 ? "Trifft in den nächsten 60 Tagen keinen Termin." : `Trifft ${found.length} ${found.length === 1 ? "Termin" : "Termine"}: ${found.slice(0, 4).map((u) => `${u.title} (${fmtDM(u.date)})`).join(", ")}${found.length > 4 ? " …" : ""}`}
        </p>
      )}
      <label className="check"><input type="checkbox" name="hideEvent" defaultChecked={rule?.hideEvent ?? false} /> Termin nicht anzeigen</label>
      <p className="hint">Er fehlt im Kalender und in den Terminlisten. Tageshinweis und Pack-Aufgabe bleiben.</p>
      <Field label="Symbol im Kalender" as="div"><EmojiPicker name="emoji" defaultValue={rule?.emoji ?? ""} allowNone noneText="–" first={["🏢", "💻", "🏊", "⚽", "🎒", "🎂", "🦷", "🎹", "🚗", "✈️"]} /></Field>
      <Field label="Hervorhebung" as="div">
        <div className="chips">
          <label className="opt"><input type="radio" name="colorKey" value="" defaultChecked={!rule?.colorKey} />Keine</label>
          {COLOR_KEYS.map((k) => (
            <label className="swatch" key={k} title={PALETTE[k].label} style={colorVars(k)}><input type="radio" name="colorKey" value={k} aria-label={PALETTE[k].label} defaultChecked={rule?.colorKey === k} /><span /></label>
          ))}
        </div>
      </Field>
      <Field label="Tageshinweis" hint="Steht am Termintag mit Uhrzeit auf Tafel und Morgenansicht, z. B. „im Büro“."><input name="hint" defaultValue={rule?.hint ?? ""} maxLength={60} /></Field>
      <Field label="Person, wenn der Termin keine hat" as="div"><PersonPicker name="personId" people={people} defaultValue={String(rule?.personId ?? "")} noneLabel="Niemand" /></Field>
      <Field label="Pack-Aufgabe" hint="Leer lassen, wenn nichts gepackt werden muss."><input name="packTitle" value={pack} onChange={(e) => setPack(e.target.value)} maxLength={100} placeholder="Schwimmsachen einpacken" /></Field>
      {pack.trim() && (
        <>
          <div className="row">
            <Field label="Tage vorher" hint="0 = am Termintag"><input type="number" name="packDaysBefore" min={0} max={14} required defaultValue={rule?.packDaysBefore ?? 1} /></Field>
            <Field label="Tageszeit">
              <select name="packTime" defaultValue={rule?.packTime ?? "evening"}><option value="morning">morgens</option><option value="day">tagsüber</option><option value="evening">abends</option></select>
            </Field>
          </div>
          <Field label="Wer packt?" as="div"><PersonPicker name="packAssigneeId" people={people} defaultValue={String(rule?.packAssigneeId ?? "")} noneLabel="Person des Termins" /></Field>
          <Field label="Schätze"><input type="number" name="packPoints" min={0} max={100} defaultValue={rule?.packPoints ?? 0} /></Field>
          <label className="check"><input type="checkbox" name="packApproval" defaultChecked={rule?.packApproval ?? false} /> Eltern müssen freigeben</label>
        </>
      )}
    </ActionForm>
  );
}
