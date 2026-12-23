import { Fold } from "./Compact";
import Link from "next/link";
import { AuditSettings, ClearHistoryButton, UndoButton } from "./AuditControls";
import { ModalButton } from "./Modal";
import { keepDays } from "@/lib/audit";
import { AREAS } from "@/lib/audit-actions";
import { details, listHistory } from "@/lib/audit-view";
import type { Ctx } from "@/lib/auth";

export type AuditQuery = { wer?: string; bereich?: string; zeit?: string; alles?: string; seite?: string };

export function AuditSection({ ctx, q }: { ctx: Ctx; q: AuditQuery }) {
  const filter = {
    familyId: ctx.family.id, who: q.wer ?? "", area: q.bereich ?? "", days: [1, 7, 30].includes(Number(q.zeit)) ? Number(q.zeit) : 0,
    minor: q.alles === "1", page: Math.max(1, Math.floor(Number(q.seite)) || 1),
  };
  const { entries, more } = listHistory(filter);
  const when = (ms: number) => new Date(ms).toLocaleString("de-DE", { timeZone: ctx.tz, dateStyle: "short", timeStyle: "short" });
  const page = (n: number) => `/verwaltung?${new URLSearchParams({ tab: "verlauf", wer: filter.who, bereich: filter.area, zeit: String(filter.days), ...(filter.minor ? { alles: "1" } : {}), seite: String(n) })}`;
  return (
    <>
      <h2 className="h3">Verlauf</h2>
      <Fold label="Filter" count={(filter.who ? 1 : 0) + (filter.area ? 1 : 0) + (filter.days ? 1 : 0) + (filter.minor ? 1 : 0)}>
      <form className="audit-filter" action="/verwaltung">
        <input type="hidden" name="tab" value="verlauf" />
        <select name="wer" defaultValue={filter.who} aria-label="Wer">
          <option value="">Alle</option>
          {ctx.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          <option value="display">Wanddisplay</option><option value="api">Home Assistant</option>
        </select>
        <select name="bereich" defaultValue={filter.area} aria-label="Bereich">
          <option value="">Alle Bereiche</option>
          {Object.entries(AREAS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select name="zeit" defaultValue={String(filter.days)} aria-label="Zeitraum">
          <option value="0">Ganzer Zeitraum</option><option value="1">Letzte 24 Stunden</option><option value="7">Letzte 7 Tage</option><option value="30">Letzte 30 Tage</option>
        </select>
        <label className="check"><input type="checkbox" name="alles" value="1" defaultChecked={filter.minor} /> auch Kleinigkeiten</label>
        <button className="btn small">Anzeigen</button>
      </form>
      </Fold>
      <div className="list">
        {entries.length === 0 && <p className="hint">Nichts gefunden.</p>}
        {entries.map((e) => (
          <div className="row-item audit" key={e.id}>
            <div className="audit-main">
              <span className={e.undone ? "audit-undone" : ""}>{e.title}</span>
              <small className="hint">{when(e.at)}, {e.who}{e.area ? `, ${e.area}` : ""}</small>
              {e.undone && <small className="hint">Zurückgenommen am {when(e.undone.at)}{e.undone.by ? ` von ${e.undone.by}` : ""}</small>}
              {e.blocked && <small className="hint">{e.blocked}</small>}
              <details>
                <summary>Einzelheiten</summary>
                {details(e.token, ctx.people).map((d, i) => (
                  <div key={i} className="audit-change">
                    <b>{d.head}</b>
                    {d.fields.map((f) => <div key={f.name}>{f.name}: {f.before !== null && f.after !== null ? `${f.before} → ${f.after}` : f.after ?? f.before}</div>)}
                  </div>
                ))}
              </details>
            </div>
            {!e.blocked && !e.undone && <UndoButton id={e.id} title={e.title} />}
          </div>
        ))}
        <div className="rowbtns">
          {filter.page > 1 && <Link className="btn small" href={page(filter.page - 1)}>Neuere</Link>}
          {more && <Link className="btn small" href={page(filter.page + 1)}>Ältere</Link>}
          <ModalButton label="Aufbewahrung" title="Aufbewahrung" className="btn small"><AuditSettings days={keepDays()} /></ModalButton>
          {ctx.user.role === "admin" && <ClearHistoryButton />}
        </div>
      </div>
    </>
  );
}
