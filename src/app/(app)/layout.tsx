import { Envelope } from "@/components/Post";
import { visibleNotes } from "@/lib/note-core";
import { getNoteSettings, openNotes } from "@/lib/notes";
import { getAiSettings } from "@/lib/ai";
import Link from "next/link";
import { Suspense } from "react";
import { HeaderWeather } from "@/components/HeaderWeather";
import { AutoRefresh, Clock, Fab, LockButton, Nav, PersonFilter } from "@/components/Shell";
import { BirthdayStrip } from "@/components/BirthdayStrip";
import { NotifyBell } from "@/components/NotifyBell";
import { getDb } from "@/db";
import { notifications } from "@/db/schema";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { TargetsProvider } from "@/components/TargetsContext";
import { CategoriesProvider, ExpeditionsProvider, PetsProvider } from "@/components/PetsContext";
import { listCategories } from "@/lib/chore-categories";
import { listExpeditions } from "@/lib/expeditions";
import { listPets } from "@/lib/pets";
import { requireCtx } from "@/lib/auth";
import { getWriteTargets } from "@/lib/google";
import { choreProgress } from "@/lib/queries";
import { nowIn } from "@/lib/dates";
import { getUpcomingBirthdays } from "@/lib/birthdays";
import { MorningWatcher } from "@/components/MorningParts";
import { EveningWatcher } from "@/components/EveningParts";
import { eveningToday } from "@/lib/evening";
import { BoardReturn } from "@/components/BoardReturn";
import { getBoardSettings } from "@/lib/board";
import { FrameOverlay } from "@/components/FrameOverlay";
import { getFrameSettings, framePhotoUrls } from "@/lib/frame";
import { getMorningSettings } from "@/lib/morning";
import { departingToday, nextTrip } from "@/lib/trips";
import { getProblems } from "@/lib/health";
import { ProblemNotice } from "@/components/ProblemNotice";
import { HelpButton } from "@/components/HelpParts";
import { FailToast } from "@/components/FailToast";
import { NewsNotice } from "@/components/NewsNotice";
import { newsNotice } from "@/lib/news-state";
import { effectState } from "@/lib/effects";
import { FxProvider } from "@/components/Fx";
import { Effects } from "@/components/Effects";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireCtx();
  const now = nowIn(ctx.tz);
  const people = ctx.people.map((p) => ({ id: p.id, name: p.name, colorKey: p.colorKey, emoji: p.emoji, photoName: p.photoName, role: p.role, login: !!p.email }));
  const birthdays = getUpcomingBirthdays(ctx.family.id, now.date);
  // Am Abreisetag erscheint die Morgenansicht auch am Wochenende (sofern sie eingeschaltet ist)
  const departing = departingToday(ctx.family.id, now.date), ms = getMorningSettings(), morning = { ...ms, weekend: ms.weekend || departing.length > 0 };
  const trip = nextTrip(ctx.family.id, now.date);
  const wt = getWriteTargets(ctx.family.id);
  const notes = getDb().select().from(notifications).where(eq(notifications.userId, ctx.user.id)).orderBy(desc(notifications.createdAt)).limit(25).all();
  const unread = Number(getDb().select({ n: sql<number>`count(*)` }).from(notifications).where(and(eq(notifications.userId, ctx.user.id), isNull(notifications.readAt))).get()?.n ?? 0);
  const post = getNoteSettings();
  const mail = post.on ? visibleNotes(openNotes(ctx.family.id, ctx.people), ctx.isDisplay, ctx.user.id) : [];
  const board = ctx.isDisplay ? getBoardSettings() : null, tafel = board?.on ? board : null; // Familien-Tafel nur am Wanddisplay
  const evening = ctx.isDisplay ? eveningToday(ctx.family.id, now.date) : null;
  const mode = ctx.canEdit ? "edit" : ctx.user.role !== "child" ? "unlock" : "denied";
  // Neuigkeiten und neue Version: nur für Eltern am eigenen Gerät, nicht an der Wand
  const news = ctx.canEdit && !ctx.isDisplay && ctx.user.role !== "child" ? newsNotice(ctx.user.id) : null;
  return (
    <FxProvider value={effectState(ctx, now.date)}>
    <TargetsProvider targets={wt.targets} defaultTarget={wt.defaultTarget}>
    <CategoriesProvider categories={listCategories(ctx.family.id)}>
    <ExpeditionsProvider expeditions={listExpeditions(ctx.family.id).map((x) => ({ id: x.id, title: x.title, emoji: x.emoji ?? "🧭" }))}>
    <PetsProvider pets={listPets(ctx.family.id).map((p) => ({ id: p.id, name: p.name, emoji: p.emoji ?? "🐾" }))}>
    <div className="app" data-display={ctx.isDisplay || undefined}>
      <Nav showTimetable={ctx.people.some((p) => p.inSchool)} showBoard={!!tafel} />
      <header className="top">
        <div className="title">
          <Clock tz={ctx.tz} initial={now.time} />
        </div>
        {/* Suspense: ein langsamer Wetterdienst hält die Seite nicht auf */}
        <Suspense fallback={null}><HeaderWeather tz={ctx.tz} link={!ctx.isDisplay} /></Suspense>
        {trip && <Link href={`/listen/packen/${trip.id}`} className="tripchip" title={`${trip.title}: ${trip.text}`}>🧳 <span className="triptext"><b>{trip.title}</b> <span>{trip.text.startsWith("noch ") && <i>noch </i>}{trip.text.replace("noch ", "")}</span></span></Link>}
        <BirthdayStrip birthdays={birthdays} />
        {post.on && <Envelope notes={mail} people={people} isDisplay={ctx.isDisplay} meId={ctx.user.id} canDelete={ctx.canEdit} />}
        <PersonFilter people={people} filterId={ctx.filterId} meId={ctx.user.id} progress={choreProgress(ctx.family.id, now.date, now.date)} />
        {ctx.isDisplay && <LockButton canEdit={ctx.canEdit} />}
        <NotifyBell unread={unread} items={notes.map((n) => ({ id: n.id, title: n.title, body: n.body, url: n.url, kind: n.kind, at: n.createdAt, read: n.readAt !== null }))} />
        {/* Das Wanddisplay bleibt ruhig: Hilfe gibt es nur an eigenen Geräten */}
        {!ctx.isDisplay && <Suspense fallback={null}><HelpButton viewer={{ kid: ctx.user.role === "child", canEdit: ctx.canEdit }} /></Suspense>}
        {ctx.canEdit
          ? <Link href="/verwaltung" className="iconbtn" aria-label="Verwaltung">⚙️</Link>
          : !ctx.isDisplay && <Link href="/konto" className="iconbtn" aria-label="Mein Gerät" title="Mein Gerät">👤</Link>}
      </header>
      <main className="page">
        {ctx.canEdit && <ProblemNotice problems={getProblems(ctx.family.id)} />}
        {news && <NewsNotice notice={news} />}
        {children}
        <Fab mode={mode} people={people} today={now.date} capture={!ctx.isDisplay && getAiSettings().on} post={post.on ? { meId: ctx.user.id, isDisplay: ctx.isDisplay, phrases: post.phrases } : null} />
      </main>
      <FailToast />
      <AutoRefresh />
      {ctx.isDisplay && <MorningWatcher settings={morning} tz={ctx.tz} mode="enter" except={departing[0] && `/listen/packen/${departing[0].id}`} />}
      {evening?.on && <EveningWatcher settings={evening} tz={ctx.tz} mode="enter" />}
      {tafel && <BoardReturn backMin={tafel.backMin} except={departing[0] && `/listen/packen/${departing[0].id}`} />}
      {ctx.isDisplay && <FrameOverlay board={tafel} settings={getFrameSettings()} morning={morning} evening={evening ?? undefined} photos={(await framePhotoUrls(ctx.family.id)).urls} tz={ctx.tz} mail={mail.length > 0} />}
    </div>
    </PetsProvider>
    </ExpeditionsProvider>
    </CategoriesProvider>
    </TargetsProvider>
    <Effects />
    </FxProvider>
  );
}
