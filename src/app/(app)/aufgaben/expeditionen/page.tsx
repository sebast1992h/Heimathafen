import { EmptyState } from "@/components/EmptyState";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ExpeditionForm, ProgressBar } from "@/components/ExpeditionParts";
import { ModalButton } from "@/components/Modal";
import { requireCtx } from "@/lib/auth";
import { colorVars } from "@/lib/colors";
import { nowIn } from "@/lib/dates";
import { dueLabel, EXP, progressText } from "@/lib/expedition-core";
import { expeditionStats, listExpeditions } from "@/lib/expeditions";

export const dynamic = "force-dynamic";

export default async function ExpeditionenPage() {
  const ctx = await requireCtx();
  if (!ctx.canEdit) redirect("/aufgaben");
  const today = nowIn(ctx.tz).date;
  const all = listExpeditions(ctx.family.id, true);
  const st = expeditionStats(ctx.family.id, all.map((x) => x.id));
  const open = all.filter((x) => x.active && !st.get(x.id)!.complete), done = all.filter((x) => x.active && st.get(x.id)!.complete), archived = all.filter((x) => !x.active);
  const card = (x: (typeof all)[number]) => {
    const s = st.get(x.id)!, due = dueLabel(x.dueOn, today, s.complete);
    return (
      <Link key={x.id} className="expcard" href={`/aufgaben/expeditionen/${x.id}`} style={colorVars(x.colorKey)}>
        <b>{x.emoji ?? EXP.emoji} {x.title}</b>
        <ProgressBar percent={s.percent} label={`${x.title}: ${s.percent} Prozent`} />
        <small>{progressText(s)}{s.backlog ? ` · ${s.backlog} im Backlog` : ""}</small>
        {due && <small className="hint">{due}</small>}
      </Link>
    );
  };
  return (
    <div className="pscroll">
      <div className="toolbar">
        <Link className="pill round" href="/aufgaben" aria-label="Zurück zu den Aufgaben">‹</Link>
        <span className="pill on">🧭 {EXP.many}</span>
        <Link className="pill round" href="/aufgaben/backlog">Backlog</Link>
        <div className="grow" />
        <ModalButton label={`+ ${EXP.one} anlegen`} title={`Neue ${EXP.one}`} className="btn primary"><ExpeditionForm /></ModalButton>
      </div>
      {all.length > 0 && <p className="hint pagehint">Eine {EXP.one} ist ein größeres Vorhaben aus vielen kleinen Aufgaben.</p>}
      {all.length === 0 && (
        <EmptyState emoji={EXP.emoji} title={`Noch keine ${EXP.one}`} help="expedition" text={`Eine ${EXP.one} bündelt viele kleine Aufgaben zu einem größeren Vorhaben und zeigt, wie weit ihr seid. Zum Beispiel „Kinderzimmer umgestalten“ oder „Garten winterfest machen“.`}>
          <ModalButton label="Erste anlegen" title={`Neue ${EXP.one}`} className="btn primary small"><ExpeditionForm /></ModalButton>
        </EmptyState>
      )}
      {open.length > 0 && <div className="expgrid">{open.map(card)}</div>}
      {done.length > 0 && <><h3 className="sect">Geschafft 🎉</h3><div className="expgrid">{done.map(card)}</div></>}
      {archived.length > 0 && <><h3 className="sect">Archiv</h3><div className="expgrid">{archived.map(card)}</div></>}
    </div>
  );
}
