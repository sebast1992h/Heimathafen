import Link from "next/link";
import { AutoRefresh, Clock, Fab, LockButton, Nav, PersonFilter } from "@/components/Shell";
import { BirthdayStrip } from "@/components/BirthdayStrip";
import { TargetsProvider } from "@/components/TargetsContext";
import { requireCtx } from "@/lib/auth";
import { getWriteTargets } from "@/lib/google";
import { choreProgress } from "@/lib/queries";
import { nowIn } from "@/lib/dates";
import { getUpcomingBirthdays } from "@/lib/birthdays";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireCtx();
  const now = nowIn(ctx.tz);
  const people = ctx.people.map((p) => ({ id: p.id, name: p.name, colorKey: p.colorKey, emoji: p.emoji, photoName: p.photoName, role: p.role }));
  const birthdays = getUpcomingBirthdays(ctx.family.id, now.date);
  const wt = getWriteTargets(ctx.family.id);
  const mode = ctx.canEdit ? "edit" : ctx.user.role !== "child" ? "unlock" : "denied";
  return (
    <TargetsProvider targets={wt.targets} defaultTarget={wt.defaultTarget}>
    <div className="app">
      <Nav />
      <header className="top">
        <div className="title">
          <Clock tz={ctx.tz} initial={now.time} />
        </div>
        <BirthdayStrip birthdays={birthdays} />
        <PersonFilter people={people} filterId={ctx.filterId} meId={ctx.user.id} progress={choreProgress(ctx.family.id, now.date)} />
        {ctx.isDisplay && <LockButton canEdit={ctx.canEdit} />}
        <Link href="/verwaltung" className="iconbtn" aria-label="Verwaltung">⚙️</Link>
      </header>
      <main className="page">
        {children}
        <Fab mode={mode} people={people} today={now.date} />
      </main>
      <AutoRefresh />
    </div>
    </TargetsProvider>
  );
}
