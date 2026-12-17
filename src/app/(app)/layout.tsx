import Link from "next/link";
import { AutoRefresh, Clock, Fab, LockButton, Nav, PersonFilter } from "@/components/Shell";
import { requireCtx } from "@/lib/auth";
import { nowIn } from "@/lib/dates";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireCtx();
  const now = nowIn(ctx.tz);
  const people = ctx.people.map((p) => ({ id: p.id, name: p.name, colorKey: p.colorKey, emoji: p.emoji, role: p.role }));
  const mode = ctx.canEdit ? "edit" : ctx.user.role !== "child" ? "unlock" : "denied";
  return (
    <div className="app">
      <Nav />
      <header className="top">
        <div className="title">
          <Clock tz={ctx.tz} initial={now.time} />
          <span className="sep">|</span>
          {ctx.family.name}
        </div>
        <div className="grow" />
        <PersonFilter people={people} filterId={ctx.filterId} />
        {ctx.isDisplay && <LockButton canEdit={ctx.canEdit} />}
        <Link href="/verwaltung" className="iconbtn" aria-label="Verwaltung">⚙️</Link>
      </header>
      <main className="page">
        {children}
        <Fab mode={mode} people={people} today={now.date} />
      </main>
      <AutoRefresh />
    </div>
  );
}
