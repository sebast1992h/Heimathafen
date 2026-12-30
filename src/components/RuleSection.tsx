// Terminregeln in der Verwaltung: Liste und Dialog.
import { ModalButton, OpenModal } from "./Modal";
import { RuleForm, type RulePreset } from "./RuleForm";
import type { Ctx } from "@/lib/auth";
import { loadCalItems } from "@/lib/calendar-items";
import { markVars } from "@/lib/colors";
import { addDays, nowIn } from "@/lib/dates";
import { idList } from "@/lib/rule-core";
import { listRules } from "@/lib/event-rules";
import { occursOn } from "@/lib/rules";

const WHEN = { morning: "morgens", day: "tagsüber", evening: "abends" };
const EXAMPLES: { name: string; preset: RulePreset }[] = [
  { name: "🏢 Büro", preset: { keywords: "Büro, Office", emoji: "🏢", colorKey: "sky", hint: "im Büro" } },
  { name: "🏊 Schwimmen", preset: { keywords: "Schwimmen", emoji: "🏊", tasks: [
    { id: undefined as unknown as number, title: "Schwimmsachen einpacken", after: false, days: 1, time: "evening", assigneeId: null, points: 0, approval: false },
    { id: undefined as unknown as number, title: "Nasses Handtuch aufhängen", after: true, days: 0, time: "evening", assigneeId: null, points: 0, approval: false },
  ] } },
  { name: "🗑️ Müll", preset: { keywords: "Müll, Tonne, Gelber Sack", partial: true, emoji: "🗑️", tasks: [{ id: undefined as unknown as number, title: "Tonne rausstellen", after: false, days: 1, time: "evening", assigneeId: null, points: 0, approval: false }] } },
];
const whenText = (t: { after: boolean; days: number }) => (t.days === 0 ? (t.after ? "danach am Tag" : "am Tag") : `${t.days} ${t.days === 1 ? "Tag" : "Tage"} ${t.after ? "danach" : "vorher"}`);

export function RuleSection({ ctx, neu }: { ctx: Ctx; neu?: string }) {
  const today = nowIn(ctx.tz).date, rules = listRules(ctx.family.id);
  const people = ctx.people.map((p) => ({ id: p.id, name: p.name, colorKey: p.colorKey, emoji: p.emoji, photoName: p.photoName }));
  // für die Vorschau im Dialog: jeder Titel einmal, mit seinem nächsten Tag
  const days = Array.from({ length: 61 }, (_, i) => addDays(today, i));
  const seen = new Set<string>();
  const upcoming = loadCalItems(ctx, today, days[60])
    .flatMap((e) => { const date = days.find((d) => occursOn(e, d)); return date ? [{ title: e.title, date, personIds: e.personIds }] : []; })
    .sort((a, b) => a.date.localeCompare(b.date))
    .filter((u) => { const k = `${u.title}|${u.personIds.join(",")}`; return !seen.has(k) && !!seen.add(k); });
  return (
    <>
      <h2 className="h3">Terminregeln</h2>
      <div className="list">
        <p className="hint">Steht ein Stichwort im Titel eines Termins (auch aus Google), greift die Regel: Symbol, Farbe, Tageshinweis, Aufgaben, Erinnerung oder Ausblenden. Der Termin selbst bleibt unverändert.</p>
        {rules.map((r) => (
          <div className={`row-item${r.colorKey ? " marked" : ""}`} style={markVars(r.colorKey)} key={r.id}>
            <span className="rulesym" aria-hidden>{r.emoji ?? "–"}</span>
            <span>{r.keywords}</span>
            <small className="hint">{[idList(r.onlyPersons).length > 0 && `nur ${idList(r.onlyPersons).map((id) => ctx.people.find((p) => p.id === id)?.name).filter(Boolean).join(", ")}`, r.hideEvent && "Termin ausgeblendet", r.noSchool && "schulfrei", r.remindMin != null && "Erinnerung", r.hint && `Hinweis „${r.hint}“`, ...r.tasks.map((t) => `${t.title} (${whenText(t)}, ${WHEN[t.time]})`)].filter(Boolean).join(" · ")}</small>
            <span style={{ marginLeft: "auto" }}><ModalButton label="Bearbeiten" title="Terminregel" className="btn small"><RuleForm rule={r} people={people} upcoming={upcoming} /></ModalButton></span>
          </div>
        ))}
        <div><ModalButton label="+ Regel anlegen" title="Neue Terminregel" className="btn primary small"><RuleForm people={people} upcoming={upcoming} /></ModalButton></div>
        <div className="chips">
          <span className="hint">Beispiele:</span>
          {EXAMPLES.map((x) => <ModalButton key={x.name} label={x.name} title="Neue Terminregel" className="btn small"><RuleForm preset={x.preset} people={people} upcoming={upcoming} /></ModalButton>)}
        </div>
        {neu && <OpenModal title="Neue Terminregel" back="/verwaltung?tab=regeln"><RuleForm preset={{ keywords: neu }} people={people} upcoming={upcoming} /></OpenModal>}
      </div>
    </>
  );
}
