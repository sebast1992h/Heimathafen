"use client";
import { EmptyState } from "./EmptyState";
import { useEffect, useRef, useState } from "react";
import { useSafeTransition } from "@/lib/use-safe-transition";
import { assignBacklog, reorderBacklog, returnToBacklog, saveBacklogItem } from "@/app/actions";
import { Avatar } from "./Avatar";
import { Fold } from "./Compact";
import { BacklogForm } from "./Forms";
import { useExpeditions } from "./PetsContext";
import { ModalButton, ModalShell } from "./Modal";
import { colorVars } from "@/lib/colors";
import { addDays, dowLabel, fmtDM, isoWeekday } from "@/lib/dates";
import { fmtMinutes, moveBefore, sortBacklog, type BacklogSort } from "@/lib/backlog";
import type { Chore } from "@/db/schema";
import type { Person } from "@/lib/types";

export type BacklogLoad = Record<string, Record<number, number>>; // Tag → Person (0 = Allgemein) → Minuten

const SORTS: [BacklogSort, string][] = [["manual", "Meine Reihenfolge"], ["new", "Neueste"], ["short", "Kürzeste zuerst"], ["long", "Längste zuerst"], ["title", "A–Z"]];
const TODS = [["", "Wie angelegt"], ["morning", "☀️ Morgens"], ["day", "📋 Tagsüber"], ["evening", "🌙 Abends"]] as const;

export function BacklogView({ items, people, load, today, initialExp = null }: { items: Chore[]; people: Person[]; load: BacklogLoad; today: string; initialExp?: number | null }) {
  const expeds = useExpeditions();
  const [exp, setExp] = useState<number | "none" | null>(initialExp);
  const [who, setWho] = useState<number | "none" | null>(null);
  const [sort, setSort] = useState<BacklogSort>("manual");
  const [sel, setSel] = useState<number[]>([]);
  const [dlg, setDlg] = useState<{ ids: number[]; date?: string } | null>(null);
  const [local, setLocal] = useState<number[] | null>(null); // Reihenfolge direkt nach dem Ziehen, bis der Server nachzieht
  const [wk, setWk] = useState(0);
  const [drag, setDrag] = useState<{ x: number; y: number; label: string } | null>(null);
  const [hover, setHover] = useState<{ day: string | null; row: { id: number; after: boolean } | null }>({ day: null, row: null });
  const hoverRef = useRef(hover);
  useEffect(() => setLocal(null), [items]);
  const [undo, setUndo] = useState<{ ids: number[]; text: string } | null>(null);
  const [err, setErr] = useState("");
  const [busy, start] = useSafeTransition();

  const cands = (c: Chore) => c.candidateIds.split(",").filter(Boolean).map(Number);
  const manual = sortBacklog(items, "manual");
  const ordered = local ? [...manual].sort((a, b) => local.indexOf(a.id) - local.indexOf(b.id)) : manual;
  const canReorder = sort === "manual" && who === null && exp === null;
  const visible = (sort === "manual" ? ordered : sortBacklog(items, sort)).filter(
    (c) => (who === null || (who === "none" ? cands(c).length === 0 : cands(c).includes(who))) && (exp === null || (exp === "none" ? !c.expeditionId : c.expeditionId === exp)),
  );
  const total = (list: Chore[]) => list.reduce((a, c) => a + (c.estimateMinutes ?? 0), 0);
  const person = (id: number) => people.find((p) => p.id === id);
  const toggle = (id: number) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const assignNow = (ids: number[], date: string, personId: number) =>
    start(async () => {
      const r = await assignBacklog(ids, date, personId);
      if ("error" in r) { setErr(r.error); return; }
      setErr("");
      setSel([]);
      setUndo({ ids, text: `${ids.length === 1 ? "1 Aufgabe" : `${ids.length} Aufgaben`} auf ${dowLabel(date)}, ${fmtDM(date)} gelegt (${person(personId)?.name}).` });
    });

  /** Auf einen Tag fallen gelassen: bei genau einer möglichen Person sofort, sonst mit Auswahl-Dialog. */
  const dropOnDay = (ids: number[], date: string) => {
    const lists = items.filter((c) => ids.includes(c.id)).map(cands);
    const common = lists.reduce<number[]>((a, b) => a.filter((x) => b.includes(x)), lists[0] ?? []);
    if (common.length === 1) assignNow(ids, date, common[0]);
    else setDlg({ ids, date });
  };

  const dropOnRow = (ids: number[], target: number, after: boolean) => {
    let order = ordered.map((c) => c.id);
    for (const id of after ? [...ids].reverse() : ids) order = moveBefore(order, id, target, after);
    setLocal(order);
    start(async () => {
      const r = await reorderBacklog(order);
      if ("error" in r) { setErr(r.error); setLocal(null); } else setErr("");
    });
  };

  const startDrag = (e: React.PointerEvent, c: Chore) => {
    if (e.button > 0) return;
    e.preventDefault();
    const ids = sel.includes(c.id) && sel.length > 1 ? sel : [c.id];
    const label = `${c.emoji ?? ""} ${c.title}${ids.length > 1 ? ` (+${ids.length - 1})` : ""}`;
    const upd = (h: typeof hover) => { hoverRef.current = h; setHover(h); };
    const move = (ev: PointerEvent) => {
      setDrag({ x: ev.clientX, y: ev.clientY, label });
      const el = document.elementFromPoint(ev.clientX, ev.clientY);
      const day = (el?.closest("[data-day]") as HTMLElement | null)?.dataset.day ?? null;
      const rowEl = el?.closest("[data-row]") as HTMLElement | null;
      const r = rowEl?.getBoundingClientRect();
      upd({ day, row: !day && canReorder && rowEl && r ? { id: Number(rowEl.dataset.row), after: ev.clientY > r.top + r.height / 2 } : null });
    };
    const end = (ev: PointerEvent, cancelled: boolean) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      const h = hoverRef.current;
      upd({ day: null, row: null });
      setDrag(null);
      void ev;
      if (cancelled) return;
      if (h.day) dropOnDay(ids, h.day);
      else if (h.row && canReorder && !ids.includes(h.row.id)) dropOnRow(ids, h.row.id, h.row.after);
    };
    const up = (ev: PointerEvent) => end(ev, false);
    const cancel = (ev: PointerEvent) => end(ev, true);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    setDrag({ x: e.clientX, y: e.clientY, label });
  };

  const [week, setWeek] = useState(false); // Handy: Wochenleiste nur auf Wunsch (und beim Ziehen)
  const active = (who !== null ? 1 : 0) + (exp !== null ? 1 : 0) + (sort !== "manual" ? 1 : 0);

  const quickAdd = (fd: FormData, form: HTMLFormElement) => {
    const title = String(fd.get("title") ?? "").trim();
    if (!title) return;
    const f = new FormData();
    f.set("title", title); f.set("emoji", "📝"); f.set("points", "1"); f.set("needsApproval", "on"); f.set("timeOfDay", "day");
    if (typeof exp === "number") f.set("expeditionId", String(exp));
    start(async () => {
      const r = await saveBacklogItem(f);
      if ("error" in r) setErr(r.error);
      else { setErr(""); form.reset(); }
    });
  };

  return (
    <div className="scroll">
      <form className="bl-add" onSubmit={(e) => { e.preventDefault(); quickAdd(new FormData(e.currentTarget), e.currentTarget); }}>
        <input name="title" placeholder="Neue Aufgabe ins Backlog … (Enter)" aria-label="Neue Backlog-Aufgabe" autoComplete="off" />
        <button className="btn primary" disabled={busy}>Hinzufügen</button>
      </form>
      {err && <p className="form-error" role="alert">{err}</p>}

      {undo && (
        <div className="bl-undo" role="status">
          <span>{undo.text}</span>
          <button type="button" className="btn small" onClick={() => start(async () => {
            for (const id of undo.ids) { const r = await returnToBacklog(id); if ("error" in r) { setErr(r.error); break; } }
            setUndo(null);
          })}>Rückgängig</button>
        </div>
      )}

      <button type="button" className="pill round fold-btn" aria-expanded={week} onClick={() => setWeek(!week)}>Woche {week ? "▴" : "▾"}</button>
      <Fold label="Filter" count={active} className="bl-filters">
      {expeds.length > 0 && (
        <div className="bl-filter bl-exp" aria-label="Expedition">
          <button type="button" className={`pill${exp === null ? " on" : ""}`} onClick={() => setExp(null)}>Alle Expeditionen</button>
          {expeds.map((x) => <button type="button" key={x.id} className={`pill${exp === x.id ? " on" : ""}`} onClick={() => setExp(exp === x.id ? null : x.id)}>{x.emoji} {x.title}</button>)}
          <button type="button" className={`pill${exp === "none" ? " on" : ""}`} onClick={() => setExp(exp === "none" ? null : "none")}>Ohne Expedition</button>
        </div>
      )}
      <div className="bl-filter">
        <button type="button" className={`pill${who === null ? " on" : ""}`} onClick={() => setWho(null)}>Alle</button>
        {people.map((p) => (
          <button type="button" key={p.id} className={`pill${who === p.id ? " on" : ""}`} onClick={() => setWho(who === p.id ? null : p.id)}>
            <Avatar p={p} size="sm" />&nbsp;{p.name}
          </button>
        ))}
        <button type="button" className={`pill${who === "none" ? " on" : ""}`} onClick={() => setWho(who === "none" ? null : "none")}>Offen</button>
        <select value={sort} onChange={(e) => setSort(e.target.value as BacklogSort)} aria-label="Sortierung">
          {SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </div>
      </Fold>
      <div className={`bl-week${week ? " open" : ""}${drag ? " dragging" : ""}`} aria-label="Die nächsten Tage: Aufgaben hierher ziehen">
        <button type="button" className="pill round" disabled={wk <= 0} onClick={() => setWk(wk - 1)} aria-label="Vorherige Tage">‹</button>
        {Array.from({ length: 7 }, (_, i) => {
          const d = addDays(today, wk * 7 + i);
          const ok = d >= today && !!load[d];
          const sum = Object.values(load[d] ?? {}).reduce((a, b) => a + b, 0);
          return (
            <div key={d} className={`bl-day${d === today ? " today" : ""}${ok ? "" : " past"}${hover.day === d ? " hot" : ""}`} {...(ok ? { "data-day": d } : {})}>
              <b>{dowLabel(d)}</b><span>{fmtDM(d)}</span>
              <small>{ok && sum > 0 ? `⏱ ${fmtMinutes(sum)}` : "\u00a0"}</small>
            </div>
          );
        })}
        <button type="button" className="pill round" disabled={wk >= 7} onClick={() => setWk(wk + 1)} aria-label="Nächste Tage">›</button>
      </div>

      <p className="hint bl-sum">
        {visible.length} {visible.length === 1 ? "Aufgabe" : "Aufgaben"}{total(visible) > 0 && ` · ⏱ ${fmtMinutes(total(visible))}`}
      </p>

      <div className="list">
        {visible.length === 0 && (items.length > 0 ? <p className="empty">Nichts für diesen Filter.</p> : <EmptyState emoji="💡" title="Das Backlog ist leer" help="backlog" text="Sammle hier, was irgendwann dran ist: „Keller aufräumen“, „Fahrrad flicken“. Oben eintippen und Enter drücken. Wenn Zeit ist, legst du die Aufgabe auf einen Tag." />)}
        {visible.map((c) => (
          <div
            className={`row-item bl-row${drag && hover.row?.id === c.id ? (hover.row.after ? " drop-after" : " drop-before") : ""}`}
            key={c.id} data-row={c.id}
          >
            <span className="grip" title="Ziehen: umsortieren oder auf einen Tag legen" aria-label={`${c.title} ziehen`} onPointerDown={(e) => startDrag(e, c)}>⠿</span>
            <input type="checkbox" checked={sel.includes(c.id)} onChange={() => toggle(c.id)} aria-label={`${c.title} auswählen`} />
            <span className="em">{c.emoji}</span>
            <span className="bl-t">
              <b>{c.title}</b>
              <small className="hint">{c.points ? `+${c.points} Punkte` : "ohne Punkte"}{c.expeditionId && expeds.find((x) => x.id === c.expeditionId) ? ` · ${expeds.find((x) => x.id === c.expeditionId)!.emoji} ${expeds.find((x) => x.id === c.expeditionId)!.title}` : ""}</small>
            </span>
            {c.estimateMinutes && <span className="tchip">⏱ {fmtMinutes(c.estimateMinutes)}</span>}
            <span className="bl-who">{cands(c).map((id) => person(id)).filter(Boolean).map((p) => <Avatar key={p!.id} p={p!} size="sm" />)}</span>
            <ModalButton label="Bearbeiten" title={c.title} className="btn small"><BacklogForm people={people} chore={c} /></ModalButton>
            <button type="button" className="btn primary small" onClick={() => setDlg({ ids: [c.id] })}>Auf Tag legen</button>
          </div>
        ))}
      </div>

      {sel.length > 0 && (
        <div className="bl-bar">
          <span>{sel.length} ausgewählt{total(items.filter((c) => sel.includes(c.id))) > 0 && ` · ⏱ ${fmtMinutes(total(items.filter((c) => sel.includes(c.id))))}`}</span>
          <button type="button" className="btn small" onClick={() => setSel([])}>Abwählen</button>
          <button type="button" className="btn primary" onClick={() => setDlg({ ids: sel })}>Auf Tag legen</button>
        </div>
      )}

      {drag && <div className="bl-ghost" style={{ left: drag.x + 12, top: drag.y + 12 }}>{drag.label}</div>}

      {dlg && (
        <ModalShell title={dlg.ids.length === 1 ? "Auf einen Tag legen" : `${dlg.ids.length} Aufgaben auf einen Tag legen`} onClose={() => setDlg(null)}>
          <AssignDialog
            chores={items.filter((c) => dlg.ids.includes(c.id))} people={people} load={load} today={today} initialDate={dlg.date}
            onDone={(text) => { setUndo({ ids: dlg.ids, text }); setSel([]); setDlg(null); }}
          />
        </ModalShell>
      )}
    </div>
  );
}

function AssignDialog({ chores, people, load, today, initialDate, onDone }: {
  chores: Chore[]; people: Person[]; load: BacklogLoad; today: string; initialDate?: string; onDone: (text: string) => void;
}) {
  const sat = addDays(today, (6 - isoWeekday(today) + 7) % 7);
  const quick: [string, string][] = [["Heute", today], ["Morgen", addDays(today, 1)], ["Wochenende", sat]];
  // Bei genau einer möglichen Person ist sie vorgewählt, sonst muss gewählt werden.
  const shared = chores.map((c) => c.candidateIds.split(",").filter(Boolean).map(Number));
  const common = shared.reduce<number[]>((a, b) => a.filter((x) => b.includes(x)), shared[0] ?? []);
  const choices = common.length > 0 ? people.filter((p) => common.includes(p.id)) : people;
  const [date, setDate] = useState(initialDate ?? addDays(today, 1));
  const [pid, setPid] = useState<number | null>(choices.length === 1 ? choices[0].id : null);
  const [tod, setTod] = useState("");
  const [err, setErr] = useState("");
  const [busy, start] = useSafeTransition();
  const day = load[date];
  const adding = chores.reduce((a, c) => a + (c.estimateMinutes ?? 0), 0);

  return (
    <div className="bl-assign">
      <ul className="bl-names">{chores.map((c) => <li key={c.id}>{c.emoji} {c.title}{c.estimateMinutes ? ` · ⏱ ${fmtMinutes(c.estimateMinutes)}` : ""}</li>)}</ul>
      <div className="field">
        <span className="lbl">Tag</span>
        <div className="chips">
          {quick.map(([l, d]) => <button type="button" key={l} className={`opt${date === d ? " on" : ""}`} onClick={() => setDate(d)}>{l}</button>)}
          <input type="date" value={date} min={today} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Datum" />
        </div>
        <small className="hint">{dowLabel(date)}, {fmtDM(date)}</small>
      </div>
      <div className="field">
        <span className="lbl">Wer macht es?</span>
        <div className="chips">
          {choices.map((p) => (
            <button type="button" key={p.id} className={`opt${pid === p.id ? " on" : ""}`} style={colorVars(p.colorKey)} onClick={() => setPid(p.id)} aria-pressed={pid === p.id}>
              <Avatar p={p} size="sm" /> {p.name}
              {day && <small className="hint"> {day[p.id] ? `schon ${fmtMinutes(day[p.id])}` : "frei"}</small>}
            </button>
          ))}
        </div>
        {pid !== null && day && adding > 0 && <small className="hint">Danach geplant: {fmtMinutes((day[pid] ?? 0) + adding)}</small>}
      </div>
      <div className="field">
        <span className="lbl">Wann am Tag</span>
        <div className="chips">{TODS.map(([k, l]) => <button type="button" key={k} className={`opt${tod === k ? " on" : ""}`} onClick={() => setTod(k)}>{l}</button>)}</div>
      </div>
      {err && <p className="form-error" role="alert">{err}</p>}
      <div className="actions">
        <button type="button" className="btn primary" disabled={busy || pid === null} onClick={() => start(async () => {
          const r = await assignBacklog(chores.map((c) => c.id), date, pid!, tod || undefined);
          if ("error" in r) setErr(r.error);
          else onDone(`${chores.length === 1 ? "1 Aufgabe" : `${chores.length} Aufgaben`} auf ${dowLabel(date)}, ${fmtDM(date)} gelegt (${people.find((p) => p.id === pid)?.name}).`);
        })}>{pid === null ? "Bitte eine Person wählen" : "Auf Tag legen"}</button>
      </div>
    </div>
  );
}
