"use client";
import { saveNoteSettings } from "@/app/note-actions";
import { NOTE_DAYS, NOTE_MAX, PHRASES_MAX } from "@/lib/note-core";
import { ActionForm } from "./ActionForm";
import { Field } from "./Forms";

export function NoteSettingsForm({ settings }: { settings: { on: boolean; days: number; phrases: string[] } }) {
  return (
    <ActionForm submitLabel="Speichern" action={saveNoteSettings}>
      <label className="check"><input type="checkbox" name="on" defaultChecked={settings.on} /> Familienpost eingeschaltet</label>
      <Field label="Ungelesene Zettel verschwinden nach">
        <select name="days" defaultValue={settings.days}>{NOTE_DAYS.map((d) => <option key={d} value={d}>{d === 1 ? "1 Tag" : `${d} Tagen`}</option>)}</select>
      </Field>
      <Field label="Fertige Sätze" hint={`Einer pro Zeile, höchstens ${PHRASES_MAX} Sätze mit je ${NOTE_MAX} Zeichen. Praktisch für alle, die noch nicht gut tippen.`}>
        <textarea name="phrases" rows={6} defaultValue={settings.phrases.join("\n")} placeholder="Ich bin bei Lina" />
      </Field>
    </ActionForm>
  );
}
