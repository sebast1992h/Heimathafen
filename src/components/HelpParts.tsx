"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { pageHelp, searchHelp, topicById, topicsFor } from "@/lib/help";
import { HELP_AREAS, type HelpArea, type HelpTopic } from "@/lib/help-content";
import { ModalShell, useModalClose } from "./Modal";

/** `kid`: Kinder am eigenen Gerät bekommen ihre eigenen, kürzeren Texte. `canEdit`: darf gerade in die Verwaltung. */
export type HelpViewer = { kid: boolean; canEdit: boolean };

/** **Fett** im Hilfetext ist eine Beschriftung aus der App. */
function Txt({ s }: { s: string }) {
  return <>{s.split("**").map((p, i) => (i % 2 ? <b key={i}>{p}</b> : <Fragment key={i}>{p}</Fragment>))}</>;
}
const Steps = ({ rows }: { rows: string[] }) => <ol className="helpsteps">{rows.map((s) => <li key={s}><Txt s={s} /></li>)}</ol>;

function Answer({ t, viewer }: { t: HelpTopic; viewer: HelpViewer }) {
  const close = useModalClose(), path = usePathname();
  const admin = !!t.href?.startsWith("/verwaltung"), here = !!t.href && t.href === path;
  return (
    <div className="helpanswer">
      {viewer.kid ? <p>{t.kid}</p> : (
        <>
          {t.text && <p><Txt s={t.text} /></p>}
          {t.steps && <Steps rows={t.steps} />}
          {t.note && <p className="helpnote"><Txt s={t.note} /></p>}
        </>
      )}
      {t.href && !here && !(admin && !viewer.canEdit) && <Link className="btn small" href={t.href} onClick={close}>{t.link} ›</Link>}
      {admin && !viewer.canEdit && !viewer.kid && <p className="helpnote">Für die Verwaltung zuerst oben auf das Schloss 🔒 tippen.</p>}
    </div>
  );
}

function Question({ t, viewer, open }: { t: HelpTopic; viewer: HelpViewer; open?: boolean }) {
  return (
    <details className="helpq" id={`h-${t.id}`} open={open}>
      <summary>{t.q}</summary>
      <Answer t={t} viewer={viewer} />
    </details>
  );
}

/** Das „?“: kurze Karte zur aktuellen Seite. */
export function HelpButton({ viewer }: { viewer: HelpViewer }) {
  const [open, setOpen] = useState(false);
  const path = usePathname(), tab = useSearchParams().get("tab");
  const page = pageHelp(path, tab);
  const card = viewer.kid ? page?.kid : page;
  const topics = (page?.topics ?? []).map(topicById).filter((t): t is HelpTopic => !!t && (!viewer.kid || !!t.kid));
  return (
    <>
      <button type="button" className="iconbtn helpbtn" aria-label="Hilfe zu dieser Seite" title="Hilfe" onClick={() => setOpen(true)}>?</button>
      {open && (
        <ModalShell title={page?.title ?? "Hilfe"} onClose={() => setOpen(false)}>
          {card && <><p className="lead">{card.text}</p><Steps rows={card.steps} /></>}
          {topics.length > 0 && <><h3 className="helphead">Fragen dazu</h3>{topics.map((t) => <Question key={t.id} t={t} viewer={viewer} />)}</>}
          {path !== "/hilfe" && <AllHelp />}
        </ModalShell>
      )}
    </>
  );
}
function AllHelp() {
  const close = useModalClose();
  return <p className="helpall"><Link className="btn" href="/hilfe" onClick={close}>🔍 Alle Fragen durchsuchen</Link></p>;
}

const TRY = ["krank", "Urlaub", "Punkte", "Mitteilungen", "Müll"], TRY_KID = ["Punkte", "Schatz", "Zettel", "Tasche"];

/** Hilfebereich mit Suche. `initial`: Frage, die aufgeklappt ist (Link aus der App). */
export function HelpCenter({ viewer, initial }: { viewer: HelpViewer; initial?: string }) {
  const [q, setQ] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const all = topicsFor(viewer.kid);
  const hits = useMemo(() => searchHelp(q, viewer.kid), [q, viewer.kid]);
  useEffect(() => { if (initial) box.current?.querySelector(`#h-${CSS.escape(initial)}`)?.scrollIntoView({ block: "center" }); }, [initial]);
  return (
    <div className="helpcenter" ref={box}>
      <h1>{viewer.kid ? "Hilfe" : "Wobei können wir helfen?"}</h1>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Stichwort, z. B. Urlaub" aria-label="Hilfe durchsuchen" autoComplete="off" />
      {!q.trim() && <div className="chips">{(viewer.kid ? TRY_KID : TRY).map((w) => <button type="button" className="opt" key={w} onClick={() => setQ(w)}>{w}</button>)}</div>}
      {q.trim() ? (
        <section aria-live="polite">
          <h2>{hits.length ? `${hits.length} ${hits.length === 1 ? "Antwort" : "Antworten"}` : "Nichts gefunden"}</h2>
          {hits.length === 0 && <p className="hint">Versuch es mit einem einzelnen, anderen Wort, oder lösche die Suche und stöbere in den Themen.</p>}
          {hits.map((t, i) => <Question key={`${q}${t.id}`} t={t} viewer={viewer} open={i === 0 && hits.length <= 3} />)}
        </section>
      ) : (Object.keys(HELP_AREAS) as HelpArea[]).map((a) => {
        const rows = all.filter((t) => t.area === a);
        return rows.length > 0 && (
          <section key={a}>
            <h2>{HELP_AREAS[a]}</h2>
            {rows.map((t) => <Question key={t.id} t={t} viewer={viewer} open={t.id === initial} />)}
          </section>
        );
      })}
    </div>
  );
}
