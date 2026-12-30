import { eq, and, asc } from "drizzle-orm";
import { getDb } from "@/db";
import { chores, rewards } from "@/db/schema";
import { pauseCard, redeemVoucher } from "@/app/card-actions";
import type { Ctx } from "@/lib/auth";
import { eligible, parseIds } from "@/lib/card-core";
import { visibleStates, visibleVouchers, type CardState, type Track } from "@/lib/cards";
import { colorVars } from "@/lib/colors";
import { nowIn } from "@/lib/dates";
import { repeatLabel } from "@/lib/rules";
import Link from "next/link";
import { ActionButton } from "./ActionForm";
import { EmptyState } from "./EmptyState";
import { Avatar } from "./Avatar";
import { CardTemplateButtons, EditCardButton, NewCardButton, type CardPerson } from "./CardForm";
import { Confetti } from "./Confetti";

const TIMES = { morning: "morgens", day: "tagsüber", evening: "abends" } as const;

function Path({ days, streak, waiting }: { days: number; streak: number; waiting: number }) {
  const label = `${streak} von ${days} Tagen geschafft`;
  if (days > 60) return <span className="mprog" role="img" aria-label={label}><i style={{ width: `${(streak / days) * 100}%` }} /></span>;
  return (
    <span className="card-path" role="img" aria-label={label}>
      {Array.from({ length: days }, (_, i) => <i key={i} className={i < streak ? "on" : i < streak + waiting ? "wait" : ""}>{i < streak ? "✓" : i + 1}</i>)}
      <span className="chest">🎁</span>
    </span>
  );
}

export function CardSection({ ctx }: { ctx: Ctx }) {
  const db = getDb();
  const today = nowIn(ctx.tz).date;
  const states = visibleStates(ctx);
  const vouchers = visibleVouchers(ctx);
  const rewardRows = db.select().from(rewards).where(eq(rewards.familyId, ctx.family.id)).all();
  const rewardList = rewardRows.filter((r) => r.active).map((r) => ({ id: r.id, label: `${r.emoji ?? ""} ${r.title}`.trim() }));
  const people: CardPerson[] = ctx.canEdit
    ? (() => {
        const all = db.select().from(chores).where(and(eq(chores.familyId, ctx.family.id), eq(chores.active, true))).orderBy(asc(chores.title)).all();
        return ctx.people.map((p) => ({
          id: p.id, name: p.name,
          chores: all.filter((c) => eligible(c, p.id)).map((c) => ({
            id: c.id, title: c.title,
            label: `${c.emoji ?? ""} ${c.title} (${TIMES[c.timeOfDay]}, ${repeatLabel(c.days, null, null, c)}${c.assigneeId === null && !parseIds(c.rotateIds).length ? ", für alle" : ""})`.trim(),
          })),
        }));
      })()
    : [];
  const person = (id: number) => ctx.people.find((p) => p.id === id);
  const names = (ids: number[]) => ids.map((id) => person(id)?.name).filter(Boolean).join(", ");
  const prize = (s: CardState) => {
    const r = rewardRows.find((x) => x.id === s.card.rewardId);
    return [r ? `${r.emoji ?? ""} ${r.title}`.trim() : "", s.card.bonus ? `+${s.card.bonus} Punkte` : ""].filter(Boolean).join(" und ");
  };
  const status = (s: CardState, t: Track) => {
    if (t.finished) return "Geschafft! 🎉";
    if (t.broken) return ctx.canEdit ? "Angehalten: eine Aufgabe fehlt oder passt nicht mehr. Bitte die Karte bearbeiten." : "Angehalten. Frag kurz ein Elternteil.";
    if (s.card.startsOn > today) return `Geht am ${s.card.startsOn.slice(8)}.${s.card.startsOn.slice(5, 7)}. los`;
    const left = s.card.days - t.streak;
    return [`Noch ${left} ${left === 1 ? "Tag" : "Tage"}`, t.waiting ? `${t.waiting} warten auf Freigabe` : "", s.paused ? "⏸ Pausiert: ein verpasster Tag schadet gerade nicht" : "",
      t.wins.length ? `schon ${t.wins.length}× geschafft` : ""].filter(Boolean).join(" · ");
  };
  const hidden = !ctx.canEdit && ctx.isDisplay && ctx.filterId === null;
  if (!ctx.canEdit && !hidden && !states.length && !vouchers.length) return null;

  return (
    <>
      <div className="card-head">
        <h2 className="h3">Schatzkarten</h2>
        {ctx.canEdit && <NewCardButton people={people} rewards={rewardList} today={today} />}
      </div>
      {hidden ? <p className="empty">Tippe oben auf dein Bild, dann siehst du deine Schatzkarten.</p> : (
        <div className="list cards">
          {vouchers.map((v) => (
            <div className="row-item voucher" key={v.id}>
              <span>🎟️ Gutschein: {v.reward}</span>
              <small className="hint">für {names(v.userIds)}, gewonnen mit „{v.card}“</small>
              <span style={{ marginLeft: "auto" }}><ActionButton action={redeemVoucher.bind(null, v.id)} className="btn primary small" keepOpen>Einlösen</ActionButton></span>
            </div>
          ))}
          {states.length === 0 && ctx.canEdit && (
            <EmptyState emoji="🗺️" title="Noch keine Schatzkarte" help="schatzkarte" className="left"
              text={people.some((p) => p.chores.length) ? "Ein Ziel über mehrere Tage am Stück, zum Beispiel 10 Tage lang Zähne putzen. Am Ende wartet ein Schatz. Beginne mit einer Vorlage:" : "Ein Ziel über mehrere Tage am Stück, zum Beispiel 10 Tage lang Zähne putzen. Am Ende wartet ein Schatz. Lege zuerst eine Aufgabe an, die sich wiederholt. Sie zählt dann für die Karte."}>
              {people.some((p) => p.chores.length) ? <CardTemplateButtons people={people} rewards={rewardList} today={today} /> : <Link className="btn small" href="/aufgaben">Zu den Aufgaben</Link>}
            </EmptyState>
          )}
          {states.map((s) => (
            <section className="tcard" key={s.card.id} aria-label={s.card.title}>
              <div className="tcard-head">
                <b>{s.card.emoji} {s.card.title}</b>
                <small className="hint">{s.card.days} Tage am Stück · Belohnung: {prize(s) || "keine mehr"}</small>
                {ctx.canEdit && (
                  <span className="tcard-tools">
                    <ActionButton action={pauseCard.bind(null, s.card.id, !s.paused)} className="btn small" keepOpen>{s.paused ? "▶ Weiter" : "⏸ Pausieren"}</ActionButton>
                    <EditCardButton people={people} rewards={rewardList} values={{
                      id: s.card.id, title: s.card.title, emoji: s.card.emoji ?? "", mode: s.card.mode, days: s.card.days, startsOn: s.card.startsOn,
                      bonus: s.card.bonus, rewardId: s.card.rewardId, repeats: s.card.repeats,
                      members: Object.fromEntries(s.members.map((m) => [m.userId, m.choreIds])),
                    }} />
                  </span>
                )}
              </div>
              {s.members.length === 0 && <small className="hint">Niemand macht mehr mit. Bitte bearbeiten oder löschen.</small>}
              {s.tracks.map((t) => {
                const won = t.wins.at(-1)?.wonOn === today;
                return (
                  <div className={`track${won ? " won" : ""}`} key={t.owner} style={colorVars(person(t.userIds[0])?.colorKey ?? "grey")}>
                    <span className="who">{t.userIds.map((id) => { const p = person(id); return p ? <Avatar key={id} p={p} size="sm" /> : null; })}<b>{t.owner === 0 ? "Team" : names(t.userIds)}</b></span>
                    <Path days={s.card.days} streak={t.finished || won ? s.card.days : t.streak} waiting={t.waiting} />
                    <small>{won && !t.finished ? "Geschafft! 🎉 Ab morgen geht es von vorn los." : status(s, t)}</small>
                    {won && <Confetti />}
                  </div>
                );
              })}
            </section>
          ))}
        </div>
      )}
    </>
  );
}
