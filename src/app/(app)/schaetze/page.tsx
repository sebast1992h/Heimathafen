import { EmptyState } from "@/components/EmptyState";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { redemptions, rewards } from "@/db/schema";
import { ActionButton } from "@/components/ActionForm";
import { Avatar } from "@/components/Avatar";
import { CardSection } from "@/components/CardSection";
import { RedeemForm, RewardForm } from "@/components/Forms";
import { ModalButton } from "@/components/Modal";
import { resolveRedemption } from "@/app/actions";
import { requireCtx } from "@/lib/auth";
import { PointsHistory, PointsTabs } from "@/components/PointsHistory";
import { COLOR_KEYS, colorVars } from "@/lib/colors";
import { balances, freePoints } from "@/lib/queries";

const EXAMPLES = [{ title: "Eis essen", emoji: "🍦", cost: 10 }, { title: "Länger aufbleiben", emoji: "🌙", cost: 20 }, { title: "Kinoabend", emoji: "🎬", cost: 50 }];

export default async function SchaetzePage({ searchParams }: { searchParams: Promise<{ v?: string; p?: string; n?: string }> }) {
  const ctx = await requireCtx();
  const q = await searchParams;
  if (q.v === "verlauf") return <PointsHistory ctx={ctx} personId={Number(q.p) || null} count={Number(q.n) || 0} />;
  const db = getDb();
  const list = db.select().from(rewards).where(eq(rewards.familyId, ctx.family.id)).all().filter((r) => r.active);
  const open = db.select().from(redemptions).where(eq(redemptions.status, "requested")).orderBy(desc(redemptions.id)).all();
  const bal = balances(), free = freePoints();
  // Wer schaut gerade? Am Kinderhandy das Kind selbst, sonst die oben gewählte Person
  const viewer = ctx.filterId ?? (!ctx.isDisplay && ctx.user.role === "child" ? ctx.user.id : null);
  const people = ctx.people.map((p) => ({ id: p.id, name: p.name, colorKey: p.colorKey, emoji: p.emoji, photoName: p.photoName }));
  const name = (id: number) => people.find((p) => p.id === id)?.name ?? "?";

  return (
    <div className="scroll">
      <PointsTabs active="schaetze" />
      <div className="balances" style={{ paddingTop: "1rem" }}>
        {people.map((p) => (
          <div className="bal" key={p.id} style={colorVars(p.colorKey)}>
            <Avatar p={p} size="md" />
            {p.name}
            <span className="coins" style={{ marginLeft: ".3rem" }}><i className="coin" />{bal[p.id] ?? 0}</span>
          </div>
        ))}
      </div>

      {open.length > 0 && (
        <>
          <h2 className="h3">Anfragen</h2>
          <div className="list">
            {open.map((r) => {
              const rw = list.find((x) => x.id === r.rewardId) ?? db.select().from(rewards).where(eq(rewards.id, r.rewardId)).get();
              return (
                <div className="row-item" key={r.id}>
                  <span>{rw?.emoji} {rw?.title}</span>
                  <small className="hint">für {name(r.userId)}, {r.cost === 0 ? "Gutschein von einer Schatzkarte" : `${r.cost} Punkte (hat ${bal[r.userId] ?? 0})`}</small>
                  {ctx.canEdit ? (
                    <span style={{ marginLeft: "auto", display: "flex", flexWrap: "wrap", justifyContent: "flex-end", gap: ".4rem" }}>
                      <ActionButton action={resolveRedemption.bind(null, r.id, true)} className="btn primary small" keepOpen>Bestätigen</ActionButton>
                      <ActionButton action={resolveRedemption.bind(null, r.id, false)} className="btn small" keepOpen>Ablehnen</ActionButton>
                    </span>
                  ) : (
                    <small className="hint" style={{ marginLeft: "auto" }}>Wartet auf ein Elternteil</small>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      <CardSection ctx={ctx} />

      <h2 className="h3">Schätze</h2>
      {list.length === 0 ? (
        <EmptyState emoji="💎" title="Noch keine Schätze" help="schatz"
          text={ctx.canEdit ? "Für erledigte Aufgaben gibt es Punkte, und die tauschen die Kinder hier gegen Belohnungen. Fang mit einer kleinen und einer großen an:" : "Hier tauschst du bald deine Punkte gegen Belohnungen. Ein Elternteil legt sie an. Was wünschst du dir?"}>
          {ctx.canEdit && <>
            {EXAMPLES.map((x) => <ModalButton key={x.title} label={`${x.emoji} ${x.title}`} title="Neuer Schatz" className="btn small"><RewardForm preset={x} /></ModalButton>)}
            <ModalButton label="+ Eigener Schatz" title="Neuer Schatz" className="btn primary small"><RewardForm /></ModalButton>
          </>}
        </EmptyState>
      ) : (
        <div className="rewards">
          {list.map((r, i) => (
            <div className="reward" key={r.id} style={colorVars(COLOR_KEYS[i % (COLOR_KEYS.length - 1)])}>
              {ctx.canEdit && (
                <span className="edit"><ModalButton label="✎" title="Schatz bearbeiten" className="iconbtn"><RewardForm reward={r} /></ModalButton></span>
              )}
              <span className="big">{r.emoji}</span>
              <h3>{r.title}</h3>
              <span className="cost"><i className="coin" />{r.cost} Punkte</span>
              {viewer !== null && (free[viewer] ?? 0) < r.cost ? (
                <span className="need">Noch {r.cost - (free[viewer] ?? 0)} {r.cost - (free[viewer] ?? 0) === 1 ? "Punkt" : "Punkte"} für {name(viewer)}</span>
              ) : (
                <ModalButton label="Einlösen" title={`${r.emoji ?? ""} ${r.title}`.trim()} className="btn primary small">
                  <RedeemForm rewardId={r.id} cost={r.cost} people={people} free={free} defaultPerson={viewer} />
                </ModalButton>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
