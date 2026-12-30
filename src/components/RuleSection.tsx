// Terminregeln in der Verwaltung: Liste und Dialog.
import { ModalButton } from "./Modal";
import { RuleForm } from "./RuleForm";
import type { Ctx } from "@/lib/auth";
import { loadCalItems } from "@/lib/calendar-items";
import { markVars } from "@/lib/colors";
import { addDays, nowIn } from "@/lib/dates";
import { listRules } from "@/lib/event-rules";
import { occursOn } from "@/lib/rules";

const WHEN = { morning: "morgens", day: "tagsüber", evening: "abends" };

export function RuleSection({ ctx }: { ctx: Ctx }) {
  const today = nowIn(ctx.tz).date, rules = listRules(ctx.family.id);
  const people = ctx.people.map((p) => ({ id: p.id, name: p.name, colorKey: p.colorKey, emoji: p.emoji, photoName: p.photoName }));
  // für die Vorschau im Dialog: jeder Titel einmal, mit seinem nächsten Tag
  const days = Array.from({ length: 61 }, (_, i) => addDays(today, i));
  const seen = new Set<string>();
  const upcoming = loadCalItems(ctx, today, days[60])
    .flatMap((e) => { const date = days.find((d) => occursOn(e, d)); return date ? [{ title: e.rawTitle ?? e.title, date }] : []; })
    .sort((a, b) => a.date.localeCompare(b.date))
    .filter((u) => !seen.has(u.title) && seen.add(u.title));
  return (
    <>
      <h2 className="h3">Terminregeln</h2>
      <div className="list">
        <p className="hint">Steht ein Stichwort im Titel eines Termins (auch aus Google), bekommt er ein Symbol, eine Farbe, einen Tageshinweis oder eine Pack-Aufgabe. Der Termin selbst bleibt unverändert.</p>
        {rules.map((r) => (
          <div className={`row-item${r.colorKey ? " marked" : ""}`} style={markVars(r.colorKey)} key={r.id}>
            <span className="rulesym" aria-hidden>{r.emoji ?? "–"}</span>
            <span>{r.keywords}</span>
            <small className="hint">{[r.hideEvent && "Termin ausgeblendet", r.hint && `Hinweis „${r.hint}“`, r.packTitle && `${r.packTitle} (${r.packDaysBefore === 0 ? "am Tag" : `${r.packDaysBefore} ${r.packDaysBefore === 1 ? "Tag" : "Tage"} vorher`}, ${WHEN[r.packTime]})`].filter(Boolean).join(" · ")}</small>
            <span style={{ marginLeft: "auto" }}><ModalButton label="Bearbeiten" title="Terminregel" className="btn small"><RuleForm rule={r} people={people} upcoming={upcoming} /></ModalButton></span>
          </div>
        ))}
        <div><ModalButton label="+ Regel anlegen" title="Neue Terminregel" className="btn primary small"><RuleForm people={people} upcoming={upcoming} /></ModalButton></div>
      </div>
    </>
  );
}
