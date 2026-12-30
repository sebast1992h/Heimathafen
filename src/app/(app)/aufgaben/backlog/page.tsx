import Link from "next/link";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { chores } from "@/db/schema";
import { BacklogView, type BacklogLoad } from "@/components/BacklogView";
import { requireCtx } from "@/lib/auth";
import { addDays, nowIn } from "@/lib/dates";
import { dayLoad } from "@/lib/backlog";

export default async function BacklogPage({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const { e } = await searchParams;
  const ctx = await requireCtx();
  if (!ctx.canEdit) redirect("/aufgaben"); // nur Eltern (am Display nur entsperrt)
  const today = nowIn(ctx.tz).date;
  const all = getDb().select().from(chores).where(eq(chores.familyId, ctx.family.id)).all().filter((c) => c.active);
  const items = all.filter((c) => c.backlog);
  const load: BacklogLoad = {};
  for (let i = 0; i <= 55; i++) {
    const d = addDays(today, i);
    load[d] = dayLoad(all, d);
  }
  const people = ctx.people.map((p) => ({ id: p.id, name: p.name, colorKey: p.colorKey, emoji: p.emoji, photoName: p.photoName }));
  return (
    <>
      <div className="toolbar">
        <Link className="pill round" href="/aufgaben" aria-label="Zurück zu den Aufgaben">‹</Link>
        <span className="pill on">Backlog</span>
        <Link className="pill round" href="/aufgaben/expeditionen">🧭 Expeditionen</Link>
      </div>
      {items.length > 0 && <p className="hint pagehint">Das Backlog ist eure Sammlung für „irgendwann“: Aufgaben ohne festen Tag. Mit „Auf Tag legen“ wird daraus eine normale Aufgabe.</p>}
      <BacklogView items={items} people={people} load={load} today={today} initialExp={Number(e) || null} />
    </>
  );
}
