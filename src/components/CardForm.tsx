"use client";
import { useState } from "react";
import { deleteCard, saveCard } from "@/app/card-actions";
import { ActionButton, ActionForm } from "./ActionForm";
import { ModalButton } from "./Modal";
import { EmojiPicker } from "./Pickers";

export type CardChoice = { id: number; label: string; title: string }; // title = zum Vorauswählen gleichnamiger Aufgaben
export type CardPerson = { id: number; name: string; chores: CardChoice[] };
export type CardValues = {
  id?: number; title: string; emoji: string; mode: "each" | "team"; days: number; startsOn: string; bonus: number; rewardId: number | null; repeats: boolean;
  members: Record<number, number[]>;
};

const TEMPLATES: { label: string; title: string; emoji: string; days: number; mode: "each" | "team"; match: RegExp }[] = [
  { label: "🦷 Zahnputz-Karte", title: "Zahnputz-Karte", emoji: "🦷", days: 10, mode: "each", match: /zahn|zähne/i },
  { label: "🧹 Zimmer-Woche", title: "Zimmer-Woche", emoji: "🧹", days: 7, mode: "each", match: /zimmer|aufräum/i },
  { label: "🤝 Team-Woche", title: "Team-Woche", emoji: "🤝", days: 7, mode: "team", match: /tisch|spülmaschine|müll|aufräum/i },
];

function Fields({ people, rewards, values, canDelete }: { people: CardPerson[]; rewards: { id: number; label: string }[]; values: CardValues; canDelete: boolean }) {
  const [members, setMembers] = useState<Record<number, number[]>>(values.members);
  const toggle = (p: CardPerson, on: boolean) => setMembers((m) => {
    if (!on) return Object.fromEntries(Object.entries(m).filter(([k]) => Number(k) !== p.id));
    // gleichnamige Aufgaben wie bei den anderen vorschlagen
    const titles = new Set(people.flatMap((o) => o.chores.filter((c) => m[o.id]?.includes(c.id)).map((c) => c.title.toLowerCase())));
    return { ...m, [p.id]: p.chores.filter((c) => titles.has(c.title.toLowerCase())).map((c) => c.id) };
  });
  const pick = (pid: number, cid: number, on: boolean) => setMembers((m) => ({ ...m, [pid]: on ? [...(m[pid] ?? []), cid] : (m[pid] ?? []).filter((x) => x !== cid) }));
  return (
    <ActionForm
      action={saveCard}
      submitLabel={values.id ? "Speichern" : "Karte anlegen"}
      extra={canDelete && <ActionButton action={() => deleteCard(values.id!)} className="btn danger" confirm="Diese Schatzkarte löschen? Gewonnene Gutscheine bleiben erhalten.">Löschen</ActionButton>}
    >
      {values.id && <input type="hidden" name="id" value={values.id} />}
      <label className="field">Name<input name="title" required maxLength={80} defaultValue={values.title} /></label>
      <div className="field">Symbol<EmojiPicker name="emoji" defaultValue={values.emoji} /></div>
      <label className="field">Tage am Stück<input type="number" name="days" min={2} max={365} required defaultValue={values.days} /></label>
      <div className="field">Wer macht mit?
        {people.map((p) => (
          <fieldset className="card-member" key={p.id}>
            <label className="check"><input type="checkbox" name={`p_${p.id}`} checked={!!members[p.id]} onChange={(e) => toggle(p, e.target.checked)} /> {p.name}</label>
            {members[p.id] && (p.chores.length === 0
              ? <small className="hint">Noch keine wiederkehrende Aufgabe. Bitte zuerst eine anlegen.</small>
              : <div className="card-chores">{p.chores.map((c) => (
                  <label className="check" key={c.id}><input type="checkbox" name={`c_${p.id}`} value={c.id} checked={members[p.id].includes(c.id)} onChange={(e) => pick(p.id, c.id, e.target.checked)} /> {c.label}</label>
                ))}</div>)}
          </fieldset>
        ))}
      </div>
      <label className="field">Bei mehreren
        <select name="mode" defaultValue={values.mode}>
          <option value="each">Jeder für sich, mit eigener Karte</option>
          <option value="team">Als Team auf einer Karte</option>
        </select>
      </label>
      <label className="field">Gratis-Schatz am Ziel
        <select name="rewardId" defaultValue={values.rewardId ?? ""}>
          <option value="">Keiner</option>
          {rewards.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
        </select>
      </label>
      <label className="field">Bonuspunkte am Ziel<input type="number" name="bonus" min={0} defaultValue={values.bonus} /></label>
      <label className="check"><input type="checkbox" name="repeats" defaultChecked={values.repeats} /> Danach wieder von vorn</label>
      <label className="field">Gezählt wird ab<input type="date" name="startsOn" required defaultValue={values.startsOn} /></label>
      <small className="hint">Ein verpasster Tag setzt die Karte auf null. Bei Krankheit oder Urlaub kannst du sie pausieren.</small>
    </ActionForm>
  );
}

type NewCardProps = { people: CardPerson[]; rewards: { id: number; label: string }[]; today: string; template?: number };
function NewCard({ people, rewards, today, template }: NewCardProps) {
  const empty: CardValues = { title: "", emoji: "🗺️", mode: "each", days: 10, startsOn: today, bonus: 5, rewardId: null, repeats: false, members: {} };
  const from = (t: (typeof TEMPLATES)[number]) => {
    const members = Object.fromEntries(people
      .map((p) => [p.id, p.chores.filter((c) => t.match.test(c.title)).map((c) => c.id)] as const)
      .filter(([, ids]) => ids.length));
    return { key: t.label, values: { ...empty, title: t.title, emoji: t.emoji, days: t.days, mode: t.mode, members } };
  };
  const [state, setState] = useState<{ key: string; values: CardValues }>(() => (template === undefined ? { key: "", values: empty } : from(TEMPLATES[template])));
  return (
    <>
      <div className="chips card-templates" aria-label="Vorlagen">
        {TEMPLATES.map((t) => <button type="button" className={`btn small${state.key === t.label ? " primary" : ""}`} key={t.label} onClick={() => setState(from(t))}>{t.label}</button>)}
      </div>
      <Fields key={state.key} people={people} rewards={rewards} values={state.values} canDelete={false} />
    </>
  );
}

/** Zum Starten von einer leeren Seite: je Vorlage ein Knopf. */
export const CardTemplateButtons = (p: NewCardProps) => <>{TEMPLATES.map((t, i) => <ModalButton key={t.label} label={t.label} title="Neue Schatzkarte" className="btn small"><NewCard {...p} template={i} /></ModalButton>)}</>;

export function NewCardButton(p: NewCardProps) {
  return <ModalButton label="+ Schatzkarte" title="Neue Schatzkarte" className="btn small primary"><NewCard {...p} /></ModalButton>;
}
export function EditCardButton({ people, rewards, values }: { people: CardPerson[]; rewards: { id: number; label: string }[]; values: CardValues }) {
  return <ModalButton label="✎" title="Schatzkarte bearbeiten" className="iconbtn"><Fields people={people} rewards={rewards} values={values} canDelete /></ModalButton>;
}
