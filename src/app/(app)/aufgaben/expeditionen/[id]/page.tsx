import { More } from "@/components/Compact";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { ExpeditionForm, ExpeditionQuickAdd, ProgressBar } from "@/components/ExpeditionParts";
import { BacklogForm } from "@/components/Forms";
import { ModalButton } from "@/components/Modal";
import { requireCtx } from "@/lib/auth";
import { colorVars } from "@/lib/colors";
import { fmtDM, nowIn } from "@/lib/dates";
import { dueLabel, EXP, progressText, stats, type TaskState } from "@/lib/expedition-core";
import { expeditionTasks, getExpedition } from "@/lib/expeditions";

export const dynamic = "force-dynamic";

const SECTIONS: [TaskState[], string][] = [
  [["backlog"], "Im Backlog"],
  [["planned"], "Geplant"],
  [["pending"], "Wartet auf Freigabe"],
  [["done"], "Geschafft"],
];

export default async function ExpeditionPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx();
  if (!ctx.canEdit) redirect("/aufgaben");
  const x = getExpedition(ctx.family.id, Number((await params).id));
  if (!x) notFound();
  const today = nowIn(ctx.tz).date;
  const tasks = expeditionTasks(ctx.family.id, [x.id]).get(x.id) ?? [];
  const s = stats(tasks.map((t) => t.state));
  const due = dueLabel(x.dueOn, today, s.complete);
  const people = ctx.people.map((p) => ({ id: p.id, name: p.name, colorKey: p.colorKey, emoji: p.emoji, photoName: p.photoName }));
  const who = (id: number | null) => people.find((p) => p.id === id);
  return (
    <div className="pscroll">
      <div className="toolbar">
        <Link className="pill round" href="/aufgaben/expeditionen" aria-label={`Zurück zu den ${EXP.many}`}>‹</Link>
        <span className="pill on titlepill">{x.emoji ?? EXP.emoji} {x.title}</span>
        <div className="grow" />
        <More>
        <Link className="btn" href={`/aufgaben/backlog?e=${x.id}`}>Im Backlog planen</Link>
        <ModalButton label="Bearbeiten" title={`${EXP.one} bearbeiten`} className="btn"><ExpeditionForm exp={x} /></ModalButton>
        </More>
      </div>
      {!x.active && <p className="bridge">Diese {EXP.one} ist archiviert.</p>}
      <div className="expsum" style={{ "--strong": colorVars(x.colorKey)["--strong" as never] } as React.CSSProperties}>
        <ProgressBar percent={s.percent} label={`${s.percent} Prozent geschafft`} />
        <b>{progressText(s)}</b>
        {due && <small className="hint">{due}</small>}
        {x.note && <p className="lead">{x.note}</p>}
      </div>
      {x.active && <ExpeditionQuickAdd expeditionId={x.id} />}
      {tasks.length === 0 && <p className="empty">Noch keine Aufgaben. Oben die erste eintragen, sie landet im Backlog.</p>}
      {SECTIONS.map(([states, label]) => {
        const list = tasks.filter((t) => states.includes(t.state));
        if (!list.length) return null;
        return (
          <section key={label} aria-label={label}>
            <h3 className="sect">{label} ({list.length})</h3>
            <div className="list">
              {list.map(({ chore: c, state, doneOn }) => {
                const a = who(c.assigneeId);
                return (
                  <div key={c.id} className="row-item" data-task={c.id}>
                    <span className="em">{c.emoji}</span>
                    <span className="bl-t"><b>{c.title}</b>
                      <small className="hint">{state === "backlog" ? "noch nicht eingeplant" : state === "planned" ? `am ${fmtDM(c.onceDate ?? today)}` : `erledigt am ${fmtDM(doneOn ?? today)}`}</small>
                    </span>
                    {a && <Avatar p={a} size="sm" />}
                    {state === "backlog" && <ModalButton label="Bearbeiten" title="Aufgabe bearbeiten" className="btn small"><BacklogForm people={people} chore={c} /></ModalButton>}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
