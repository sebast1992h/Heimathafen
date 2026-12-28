"use client";
import { useEffect, useState } from "react";
import { removeNote, readNote, sendNote } from "@/app/note-actions";
import { NOTE_MAX, noteLength, type NoteView } from "@/lib/note-core";
import type { Person } from "@/lib/types";
import { ActionButton, ActionForm } from "./ActionForm";
import { Avatar } from "./Avatar";
import { ModalShell } from "./Modal";

/** Der eine Umschlag: nur da, wenn Post wartet. Auf dem Board steht nie Text offen. */
export function Envelope({ notes, people, isDisplay, meId, canDelete }: { notes: NoteView[]; people: Person[]; isDisplay: boolean; meId: number; canDelete: boolean }) {
  const [open, setOpen] = useState(false);
  const [who, setWho] = useState<number | null>(null);
  const waiting = people.filter((p) => notes.some((n) => n.open.includes(p.id)));
  // Aus der Mitteilung heraus direkt öffnen
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("post")) return;
    url.searchParams.delete("post");
    window.history.replaceState(window.history.state, "", url);
    setOpen(true);
  }, []);
  const close = () => { setOpen(false); setWho(null); };
  const me = isDisplay ? who : meId;
  const mine = me === null ? [] : notes.filter((n) => n.open.includes(me));
  const cur = mine[0];
  const from = cur && people.find((p) => p.id === cur.fromId);
  if (!notes.length && !open) return null;
  return (
    <>
      {notes.length > 0 && (
        // neuer Schlüssel bei neuer Post: der Umschlag wackelt einmal
        <button type="button" key={Math.max(...notes.map((n) => n.id))} className="envelope" onClick={() => setOpen(true)}
          aria-label={`Post für ${waiting.map((p) => p.name).join(", ")}`}>
          <span aria-hidden>✉️</span>
          {isDisplay && <span className="envfaces">{waiting.slice(0, 3).map((p) => <Avatar key={p.id} p={p} size="sm" />)}</span>}
        </button>
      )}
      {open && (
        <ModalShell title="Familienpost" onClose={close}>
          {isDisplay && who === null && waiting.length > 0 && (
            <>
              <p className="lead">Wer bist du?</p>
              <div className="whopick">
                {waiting.map((p) => <button key={p.id} type="button" onClick={() => setWho(p.id)}><Avatar p={p} size="lg" /><span>{p.name}</span></button>)}
              </div>
            </>
          )}
          {cur && (
            <div className="postnote" key={cur.id}>
              <p className="notefrom">{from && <Avatar p={from} size="md" />} <span>von <b>{from?.name ?? "jemandem"}</b>{cur.toId === null ? " an alle" : ""}</span></p>
              <p className="notetext">{cur.text}</p>
              <div className="actions">
                {canDelete && <ActionButton className="btn danger" keepOpen confirm="Zettel für alle entfernen?" action={() => removeNote(cur.id)}>Entfernen</ActionButton>}
                <ActionButton className="btn primary" keepOpen action={() => readNote(cur.id, me!)}>Gelesen</ActionButton>
              </div>
              {mine.length > 1 && <p className="hint">Danach {mine.length === 2 ? "wartet noch einer" : `warten noch ${mine.length - 1}`}.</p>}
            </div>
          )}
          {!cur && (me !== null || waiting.length === 0) && <p className="lead">Keine weitere Post. 👍</p>}
        </ModalShell>
      )}
    </>
  );
}

/** Zettel schreiben: an wen, was, senden. Am Wanddisplay zuerst: von wem. */
export function NoteForm({ people, meId, isDisplay, phrases }: { people: Person[]; meId: number; isDisplay: boolean; phrases: string[] }) {
  const [from, setFrom] = useState<number | null>(isDisplay ? null : meId);
  const [to, setTo] = useState<string | null>(null);
  const [text, setText] = useState("");
  const faces = (list: Person[], value: string | null, pick: (v: string) => void, all?: boolean) => (
    <div className="whopick">
      {list.map((p) => <button key={p.id} type="button" aria-pressed={value === String(p.id)} onClick={() => pick(String(p.id))}><Avatar p={p} size="lg" /><span>{p.name}</span></button>)}
      {all && <button type="button" aria-pressed={value === "all"} onClick={() => pick("all")}><span className="avatar lg" aria-hidden>👨‍👩‍👧</span><span>Alle</span></button>}
    </div>
  );
  return (
    <ActionForm className="noteform" submitLabel="Senden" action={sendNote}>
      {isDisplay && (
        <div className="field"><span className="lbl">Wer bist du?</span>
          {faces(people, from === null ? null : String(from), (v) => { setFrom(Number(v)); if (to === v) setTo(null); })}
        </div>
      )}
      {from !== null && (
        <div className="field"><span className="lbl">Für wen?</span>
          {faces(people.filter((p) => p.id !== from), to, setTo, true)}
        </div>
      )}
      <input type="hidden" name="fromId" value={from ?? ""} />
      <input type="hidden" name="toId" value={to ?? ""} />
      {phrases.length > 0 && (
        <div className="chips" role="group" aria-label="Fertige Sätze">
          {phrases.map((s) => <button key={s} type="button" className="btn small" aria-pressed={text === s} onClick={() => setText(s)}>{s}</button>)}
        </div>
      )}
      <label className="field"><span className="lbl">Dein Zettel</span>
        <textarea name="text" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="Viel Glück bei der Mathearbeit! 🍀" />
        <small className="hint">{noteLength(text)} von {NOTE_MAX} Zeichen. Am Wanddisplay kann jeder die Post öffnen.</small>
      </label>
    </ActionForm>
  );
}
