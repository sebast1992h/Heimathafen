import Link from "next/link";
import { desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { pointLedger } from "@/db/schema";
import { Avatar } from "./Avatar";
import type { Ctx } from "@/lib/auth";
import { colorVars } from "@/lib/colors";
import { addDays, dowLabel, fmtDM, nowIn, weekStart } from "@/lib/dates";
import { balances } from "@/lib/queries";

const PAGE = 50;

export function PointsTabs({ active, p }: { active: "schaetze" | "verlauf"; p?: number | null }) {
  return (
    <div className="toolbar" style={{ paddingBottom: 0 }}>
      <div className="grow" />
      <div className="viewswitch" role="tablist" aria-label="Bereich">
        <Link role="tab" aria-selected={active === "schaetze"} className={`pill${active === "schaetze" ? " on" : ""}`} href="?">Schätze</Link>
        <Link role="tab" aria-selected={active === "verlauf"} className={`pill${active === "verlauf" ? " on" : ""}`} href={p ? `?v=verlauf&p=${p}` : "?v=verlauf"}>Verlauf</Link>
      </div>
    </div>
  );
}

export function PointsHistory({ ctx, personId, count }: { ctx: Ctx; personId: number | null; count: number }) {
  const people = ctx.people;
  const pid = people.some((p) => p.id === personId) ? personId : null;
  const limit = Math.max(PAGE, Math.min(2000, count || PAGE));
  const ids = (pid ? [pid] : people.map((p) => p.id));
  const db = getDb();
  const fetched = db.select().from(pointLedger).where(inArray(pointLedger.userId, ids)).orderBy(desc(pointLedger.id)).limit(limit + 1).all();
  const more = fetched.length > limit;
  const rows = fetched.slice(0, limit);
  const bal = balances();

  const today = nowIn(ctx.tz).date;
  const dayOf = (ts: number) => nowIn(ctx.tz, new Date(ts)).date;
  const wk = weekStart(today);
  // Wochensumme je Person aus den letzten 8 Tagen
  const recent = db.select().from(pointLedger).where(inArray(pointLedger.userId, people.map((p) => p.id))).orderBy(desc(pointLedger.id)).limit(1500).all()
    .filter((r) => dayOf(r.createdAt) >= wk);
  const week = (uid: number) => {
    const mine = recent.filter((r) => r.userId === uid);
    return { plus: mine.filter((r) => r.delta > 0).reduce((s, r) => s + r.delta, 0), minus: -mine.filter((r) => r.delta < 0).reduce((s, r) => s + r.delta, 0) };
  };

  // Stand nach jeder Buchung (nur bei einer Person eindeutig)
  const after = new Map<number, number>();
  if (pid) {
    let b = bal[pid] ?? 0;
    for (const r of rows) {
      after.set(r.id, b);
      b -= r.delta;
    }
  }
  const label = (d: string) => (d === today ? "Heute" : d === addDays(today, -1) ? "Gestern" : `${dowLabel(d)}, ${fmtDM(d)}`);
  const name = (id: number) => people.find((p) => p.id === id);
  const days: { day: string; items: typeof rows }[] = [];
  for (const r of rows) {
    const d = dayOf(r.createdAt);
    if (!days.length || days[days.length - 1].day !== d) days.push({ day: d, items: [] });
    days[days.length - 1].items.push(r);
  }
  const time = (ts: number) => new Intl.DateTimeFormat("de-DE", { timeZone: ctx.tz, hour: "2-digit", minute: "2-digit" }).format(ts);
  const href = (p: number | null, n?: number) => `?v=verlauf${p ? `&p=${p}` : ""}${n ? `&n=${n}` : ""}`;

  return (
    <div className="scroll">
      <PointsTabs active="verlauf" p={pid} />
      <div className="toolbar">
        <Link className={`pill${pid === null ? " on" : ""}`} href={href(null)}>Alle</Link>
        {people.map((p) => (
          <Link key={p.id} className={`pill${pid === p.id ? " on" : ""}`} href={href(p.id)}>{p.name}</Link>
        ))}
      </div>
      <div className="sums">
        {(pid ? people.filter((p) => p.id === pid) : people).map((p) => {
          const w = week(p.id);
          return (
            <div className="sumcard" key={p.id} style={colorVars(p.colorKey)}>
              <span style={{ display: "flex", alignItems: "center", gap: ".4rem", fontWeight: 800 }}><Avatar p={p} size="sm" />{p.name}</span>
              <b>{bal[p.id] ?? 0} Punkte</b>
              <small>Diese Woche +{w.plus} / −{w.minus}</small>
            </div>
          );
        })}
      </div>
      {rows.length === 0 && <p className="empty">Noch keine Buchungen. Sobald Aufgaben freigegeben oder Schätze eingelöst werden, erscheinen sie hier.</p>}
      <div className="hist">
        {days.map((g) => (
          <div key={g.day} style={{ display: "grid", gap: ".4rem" }}>
            <div className="hday">{label(g.day)}</div>
            {g.items.map((r) => (
              <div className="hrow" key={r.id}>
                {!pid && name(r.userId) && <Avatar p={name(r.userId)!} size="sm" />}
                <span className="why"><b>{r.reason}</b><small>{time(r.createdAt)} Uhr{!pid && name(r.userId) ? ` · ${name(r.userId)!.name}` : ""}</small></span>
                <span className={`delta ${r.delta >= 0 ? "plus" : "minus"}`}>{r.delta > 0 ? "+" : ""}{r.delta}</span>
                {pid && <span className="after">Stand {after.get(r.id)}</span>}
              </div>
            ))}
          </div>
        ))}
        {more && <div><Link className="btn small" href={href(pid, limit + PAGE)}>Ältere anzeigen</Link></div>}
      </div>
    </div>
  );
}
