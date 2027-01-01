import { AbsenceSection } from "@/components/AbsenceSection";
import { EffectSettingsForm } from "@/components/EffectSettingsForm";
import { getEffectSettings } from "@/lib/effects";
import type { EffectSettings } from "@/lib/effects-core";
import { RuleSection } from "@/components/RuleSection";
import { TaskList } from "@/components/TaskList";
import { listCategories } from "@/lib/chore-categories";
import { withHistory } from "@/lib/turns";
import { parseIds, resolveAssignee } from "@/lib/pet-core";
import { getAbsences } from "@/lib/pets";
import { NoteSettingsForm } from "@/components/NoteSettings";
import { getNoteSettings } from "@/lib/notes";
import { SwipeRow } from "@/components/Compact";
import { AuditSection, type AuditQuery } from "@/components/AuditSection";
import { ApiSection } from "@/components/ApiSection";
import Link from "next/link";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { COLOR_KEYS } from "@/lib/colors";
import { getDb } from "@/db";
import { choreCompletions, chores } from "@/db/schema";
import { Avatar } from "@/components/Avatar";
import { AiSettingsForm, AiTestButton } from "@/components/AiSettings";
import { getAiSettings, getUsage, modelOf } from "@/lib/ai";
import { getMealPrefs } from "@/lib/meal-prefs";
import { prefsText } from "@/lib/meal-suggest";
import { MealPrefsForm } from "@/components/MealPrefsForm";
import { PROVIDERS } from "@/lib/ai-core";
import { VersionSection } from "@/components/VersionSection";
import { NewsSection } from "@/components/NewsSection";
import { BackupNowButton, BackupSettingsForm, RestoreButton } from "@/components/BackupParts";
import { BringSection } from "@/components/BringSection";
import { DevicePanel } from "@/components/DevicePanel";
import { BoardSettingsForm, ChoreForm, EveningSettingsForm, FramePhotos, FrameSettingsForm, MorningSettingsForm, UserForm, ViewSettingsForm } from "@/components/Forms";
import { GoogleSection } from "@/components/GoogleSection";
import { MealieSection } from "@/components/MealieSection";
import { ImmichPhotosForm } from "@/components/ImmichPhotos";
import { ImmichSection } from "@/components/ImmichSection";
import { immichConfig, immichState } from "@/lib/immich";
import { ModalButton } from "@/components/Modal";
import { requireCtx, type Ctx } from "@/lib/auth";
import { backupDir, checkTarget, getBackupSettings, listBackups } from "@/lib/backup";
import { dirResponds } from "@/lib/reach";
import { nowIn } from "@/lib/dates";
import { getBoardSettings } from "@/lib/board";
import { framePhotoUrls, getFrameSettings, listFramePhotos } from "@/lib/frame";
import { STATES } from "@/lib/holidays";
import { getMorningSettings } from "@/lib/morning";
import { getEveningSettings } from "@/lib/evening";
import { repeatLabel } from "@/lib/rules";
import { schoolFetchedAt, schoolHolidayRows } from "@/lib/school-holidays";
import { getSetting } from "@/lib/settings";
import type { User } from "@/db/schema";
import type { Person } from "@/lib/types";
import { getViewSettings } from "@/lib/view-settings";

const ROLE = { admin: "Admin", parent: "Elternteil", child: "Kind" } as const;

const TABS = [
  ["profile", "Familie"],
  ["aufgaben", "Aufgaben"],
  ["regeln", "Terminregeln"],
  ["essen", "Essen"],
  ["anzeige", "Anzeige"],
  ["verbindungen", "Verbindungen"],
  ["ki", "KI"],
  ["geraet", "Benachrichtigungen und Gerät"],
  ["sicherung", "Datensicherung"],
  ["verlauf", "Verlauf"],
  ["version", "Neuigkeiten"],
] as const;
/** Ohne passwordHash und pinHash: alles, was hier übergeben wird, steht im Quelltext der Seite. */
const userFormData = (p: User) => ({
  id: p.id, name: p.name, role: p.role, colorKey: p.colorKey, emoji: p.emoji, photoName: p.photoName, aliases: p.aliases, email: p.email, inSchool: p.inSchool, birthday: p.birthday,
});
type Tab = (typeof TABS)[number][0];

export default async function VerwaltungPage({ searchParams }: { searchParams: Promise<{ tab?: string; google?: string; google_error?: string; neu?: string } & AuditQuery> }) {
  const ctx = await requireCtx();
  if (!ctx.canEdit) redirect(ctx.isDisplay ? "/kalender" : "/konto"); // Verwaltung nur für Eltern (am Wandtablet nach der PIN)
  const q = await searchParams;
  // Rückkehr von Google/Bring!/Mealie landet bei den Verbindungen
  const tab: Tab = (TABS.find(([k]) => k === q.tab)?.[0]) ?? (q.google || q.google_error ? "verbindungen" : "profile");
  const today = nowIn(ctx.tz).date;
  const people = ctx.people.map((p) => ({ id: p.id, name: p.name, colorKey: p.colorKey, emoji: p.emoji, photoName: p.photoName }));
  const who = (id: number | null) => ctx.people.find((p) => p.id === id)?.name ?? "Allgemein";

  return (
    <div className="scroll">
      <nav className="tabs" aria-label="Verwaltung">
        <SwipeRow className="tabrow">
        {TABS.map(([k, label]) => (
          <Link key={k} href={`/verwaltung?tab=${k}`} className={`tab${tab === k ? " on" : ""}`} aria-current={tab === k ? "page" : undefined}>{label}</Link>
        ))}
        </SwipeRow>
      </nav>
      <div className="tabbody">
        {tab === "profile" && (
          <>
      <h2 className="h3">Profile</h2>
      <div className="list">
        {ctx.people.map((p) => (
          <div className="row-item" key={p.id}>
            <Avatar p={p} size="md" />
            <span>{p.name}</span>
            <small className="hint">{ROLE[p.role]}{p.email ? `, ${p.email}` : ", ohne Anmeldung"}</small>
            {ctx.canEdit && (
              <span style={{ marginLeft: "auto" }}>
                <ModalButton label="Bearbeiten" title={p.name} className="btn small"><UserForm user={userFormData(p)} canDelete={p.role !== "admin" && p.id !== ctx.user.id} /></ModalButton>
              </span>
            )}
          </div>
        ))}
        {ctx.canEdit && <div><ModalButton label="+ Profil hinzufügen" title="Neues Profil" className="btn primary small"><UserForm defaultColor={COLOR_KEYS.find((k) => !ctx.people.some((p) => p.colorKey === k))} /></ModalButton></div>}
      </div>
      <AbsenceSection ctx={ctx} />
          </>
        )}
        {tab === "regeln" && <RuleSection ctx={ctx} neu={q.neu?.slice(0, 100)} />}
        {tab === "aufgaben" && <AufgabenTab ctx={ctx} today={today} people={people} who={who} />}
        {tab === "essen" && <EssenTab />}
        {tab === "anzeige" && <AnzeigeTab ctx={ctx} />}
        {tab === "verbindungen" && (
          <>
            <GoogleSection ctx={ctx} flash={{ ok: q.google === "ok", error: q.google_error }} />
            <BringSection ctx={ctx} />
            <MealieSection ctx={ctx} />
            <ImmichSection ctx={ctx} />
            <ApiSection tz={ctx.tz} />
          </>
        )}
        {tab === "ki" && <KiTab />}
        {tab === "geraet" && <DevicePanel ctx={ctx} />}
        {tab === "sicherung" && <BackupSection />}
        {tab === "version" && ctx.user.role !== "child" && <><VersionSection tz={ctx.tz} /><NewsSection /></>}
        {tab === "verlauf" && ctx.user.role !== "child" && <AuditSection ctx={ctx} q={q} />}
      </div>
    </div>
  );
}

function EssenTab() {
  const prefs = getMealPrefs(), on = getAiSettings().on;
  return (
    <>
      <h2 className="h3">Essensvorlieben</h2>
      <div className="list">
        <div className="row-item">
          <span>{prefsText(prefs)}</span>
          <small className="hint">Gilt für die ganze Familie{prefs.persons ? `, ${prefs.persons} Personen` : ""}</small>
          <span style={{ marginLeft: "auto" }}><ModalButton label="Ändern" title="Essensvorlieben" className="btn small"><MealPrefsForm prefs={prefs} /></ModalButton></span>
        </div>
        <p className="hint">{on ? "Wird bei „✨ Vorschlagen“ im Essensplan berücksichtigt." : <>Für Vorschläge im Essensplan muss die <Link className="link" href="/verwaltung?tab=ki">KI eingerichtet</Link> sein.</>}</p>
      </div>
    </>
  );
}

function KiTab() {
  const s = getAiSettings(), u = getUsage(), m = modelOf(s);
  const usd = (n: number) => n.toLocaleString("de-DE", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
  return (
    <>
      <h2 className="h3">KI</h2>
      <div className="list">
        <div className="row-item">
          <span>{s.on ? `Ein: ${PROVIDERS[s.provider]}, ${m.label}${m.auto ? " (automatisch)" : ""}` : "Aus"}</span>
          <small className="hint">Diesen Monat {u.count} {u.count === 1 ? "Auswertung" : "Auswertungen"}, ca. {usd(u.usd)} von {usd(s.limit)} USD</small>
          <span style={{ marginLeft: "auto" }}><ModalButton label="Einrichten" title="Erfassen mit KI" className="btn small"><AiSettingsForm settings={s} /></ModalButton></span>
        </div>
        {s.on && <div className="row-item"><Link className="btn primary small" href="/erfassen">Aus Foto oder Text erfassen</Link><AiTestButton /></div>}
        {s.on && m.missing && <p className="form-error" role="alert">Das gewählte Modell „{m.label}“ gibt es nicht mehr. Bitte unter „Einrichten“ ein anderes wählen.</p>}
        {s.on && !m.missing && !m.price && <p className="hint">Für dieses Modell kennt Heimathafen den Preis nicht und rechnet deshalb sehr teuer.</p>}
        <p className="hint">Ein Foto, ein PDF oder ein Satz wird zu Vorschlägen für Kalender, Aufgaben, Einkauf, Stundenplan oder Rezepte. Ausgeschaltet verlässt nichts davon das Haus. Du brauchst ein eigenes API-Konto beim Anbieter.</p>
      </div>
    </>
  );
}

function AufgabenTab({ ctx, today, people, who }: { ctx: Ctx; today: string; people: Person[]; who: (id: number | null) => string }) {
  const list = withHistory(getDb().select().from(chores).where(eq(chores.familyId, ctx.family.id)).all().filter((c) => c.active && !c.backlog));
  // Einmalige Aufgaben verschwinden, sobald sie erledigt (und gegebenenfalls freigegeben) sind, und nach ihrem Tag
  const done = new Set(getDb().select({ id: choreCompletions.choreId }).from(choreCompletions).where(eq(choreCompletions.status, "approved")).all().map((x) => x.id));
  const shown = list.filter((c) => !c.onceDate || (c.onceDate >= today && !done.has(c.id)));
  const absences = getAbsences(ctx.family.id);
  const categories = listCategories(ctx.family.id);
  const face = (id: number) => { const p = people.find((x) => x.id === id); return p ? <Avatar key={id} p={p} size="sm" /> : null; };
  const rows = shown.map((c) => {
    const turns = parseIds(c.rotateIds);
    return {
      id: c.id,
      categoryId: categories.some((k) => k.id === c.categoryId) ? c.categoryId : null,
      node: (
        <div className="row-item taskrow">
          <span>{c.emoji} {c.title}</span>
          <small className="hint taskwho">
            {turns.length > 0 ? <>{turns.map(face)} ⇄ jetzt {who(resolveAssignee(c, today, absences))}</> : who(c.assigneeId)}
          </small>
          <small className="hint">{repeatLabel(c.days, c.onceDate, c.overdueSince, c)} · {{ morning: "morgens", day: "tagsüber", evening: "abends" }[c.timeOfDay]} · ★ {c.points}{c.needsApproval ? " · mit Freigabe" : ""}</small>
          {ctx.canEdit && (
            <span style={{ marginLeft: "auto" }}>
              <ModalButton label="Bearbeiten" title={c.title} className="btn small"><ChoreForm people={people} chore={c} today={today} /></ModalButton>
            </span>
          )}
        </div>
      ),
    };
  });
  return (
    <>
      <h2 className="h3">Aufgaben</h2>
      <TaskList categories={categories} rows={rows} canEdit={ctx.canEdit} people={people} today={today} />
    </>
  );
}

const effectSummary = (s: EffectSettings) => {
  const all = Object.values(s).flatMap((v) => Object.values(v));
  return all.every(Boolean) ? "Alle an" : all.some(Boolean) ? "Teilweise an" : "Alle aus";
};

async function AnzeigeTab({ ctx }: { ctx: Ctx }) {
  const vs = getViewSettings(), ns = getNoteSettings();
  const ms = getMorningSettings(), es = getEveningSettings(), bs = getBoardSettings();
  const fx = getEffectSettings();
  const fs = getFrameSettings(), fphotos = listFramePhotos(ctx.family.id), fsrc = await framePhotoUrls(ctx.family.id);
  const nPhotos = fsrc.urls.length, photoWord = `${nPhotos} ${nPhotos === 1 ? "Foto" : "Fotos"}${fs.source === "folder" ? " im Ordner" : fs.source === "immich" ? " aus Immich" : ""}`;
  const imm = !!immichConfig(), ist = immichState();
  const shAt = schoolFetchedAt(vs.state), shErr = getSetting(`sh_error_${vs.state}`);
  const schoolStatus = shErr ? "nicht geladen (wird erneut versucht)" : shAt && schoolHolidayRows("0000-01-01", "9999-12-31", vs.state).length ? "sichtbar" : "noch nicht geladen";
  return (
    <>
      <h2 className="h3">Ansicht und Feiertage</h2>
      <div className="list">
        <div className="row-item">
          <span>{vs.weekMode === "rolling" ? `Wochenansicht rollierend (${vs.weekBack} zurück, heute, ${6 - vs.weekBack} voraus)` : "Wochenansicht Montag bis Sonntag"}</span>
          <small className="hint">{STATES[vs.state]}{vs.showHolidays ? ", Feiertage sichtbar" : ", Feiertage aus"}{vs.showSchoolHolidays ? `, Schulferien ${schoolStatus}` : ", Schulferien aus"}</small>
          {ctx.canEdit && <span style={{ marginLeft: "auto" }}><ModalButton label="Ändern" title="Ansicht und Feiertage" className="btn small"><ViewSettingsForm settings={vs} /></ModalButton></span>}
        </div>
      </div>

      <h2 className="h3">Effekte</h2>
      <div className="list">
        <div className="row-item">
          <span>{effectSummary(fx)}</span>
          <small className="hint">Konfetti, Schatztruhe, Geburtstag und Silvester, getrennt für Wanddisplay, Eltern und Kinder</small>
          {ctx.canEdit && <span style={{ marginLeft: "auto" }}><ModalButton label="Ändern" title="Effekte" className="btn small"><EffectSettingsForm settings={fx} /></ModalButton></span>}
        </div>
      </div>

      <h2 className="h3">Familien-Tafel</h2>
      <div className="list">
        <div className="row-item">
          <span>{bs.on ? "Startansicht am Wanddisplay" : "Aus"}</span>
          <small className="hint">{bs.on ? (bs.backMin ? `Zurück nach ${bs.backMin} Min. ohne Berührung` : "Kein automatisches Zurück") : "Das Wanddisplay startet mit dem Kalender"}</small>
          {ctx.canEdit && <span style={{ marginLeft: "auto" }}><ModalButton label="Ändern" title="Familien-Tafel" className="btn small"><BoardSettingsForm settings={bs} /></ModalButton></span>}
        </div>
      </div>

      <h2 className="h3">Morgenansicht</h2>
      <div className="list">
        <div className="row-item">
          <span>{ms.on ? `Automatisch ${ms.start}–${ms.end} Uhr${ms.weekend ? ", auch am Wochenende" : ", Mo–Fr"}` : "Aus"}</span>
          <small className="hint">{ms.placeName ? `Wetter für ${ms.placeName}` : "Ohne Wetter"}</small>
          <span style={{ marginLeft: "auto", display: "flex", gap: ".4rem" }}>
            <Link className="btn small" href="/morgen?preview=1">Ansehen</Link>
            {ctx.canEdit && <ModalButton label="Ändern" title="Morgenansicht" className="btn small"><MorningSettingsForm settings={ms} /></ModalButton>}
          </span>
        </div>
      </div>

      <h2 className="h3">Bereit für morgen?</h2>
      <div className="list">
        <div className="row-item">
          <span>{es.on ? `Automatisch ${es.start}–${es.end} Uhr${es.weekend ? ", jeden Abend" : ", So–Do"}` : "Aus"}</span>
          <small className="hint">Zeigt abends, was für morgen noch fehlt</small>
          <span style={{ marginLeft: "auto", display: "flex", gap: ".4rem" }}>
            <Link className="btn small" href="/abend?preview=1">Ansehen</Link>
            {ctx.canEdit && <ModalButton label="Ändern" title="Bereit für morgen?" className="btn small"><EveningSettingsForm settings={es} /></ModalButton>}
          </span>
        </div>
      </div>

      <h2 className="h3">Fotorahmen und Ruhemodus</h2>
      <div className="list">
        <div className="row-item">
          <span>{fs.frameOn ? `Fotorahmen nach ${fs.idleMin} Min. Ruhe, ${photoWord}` : `Fotorahmen aus (${photoWord})`}</span>
          {fsrc.error && <small className="hint" style={{ color: "var(--danger, #b3261e)" }}>{fsrc.error}</small>}
          {fs.source === "immich" && (ist.todo > 0 || ist.at) && (
            <small className="hint">{ist.todo > 0 ? `Lädt Fotos, ${ist.done} von ${ist.todo}` : `${ist.total.toLocaleString("de-DE")} passen zur Auswahl, abgeglichen ${ist.at} Uhr`}</small>
          )}
          <small className="hint">{fs.sleepOn ? `Ruhemodus ${fs.sleepStart}–${fs.sleepEnd} Uhr` : "Ruhemodus aus"}</small>
          {ctx.canEdit && (
            <span className="rowbtns">
              {imm && <ModalButton label={fs.source === "immich" ? "Fotos" : "Fotos aus Immich"} title="Fotos aus Immich" className="btn small"><ImmichPhotosForm active={fs.source === "immich"} /></ModalButton>}
              {fs.source !== "immich" && <ModalButton label="Fotos" title="Fotos für den Fotorahmen" className="btn small"><FramePhotos folderMode={fs.source === "folder"} photos={fphotos.map((p) => ({ id: p.id, image: p.image }))} /></ModalButton>}
              <ModalButton label="Ändern" title="Fotorahmen und Ruhemodus" className="btn small"><FrameSettingsForm settings={fs} immich={imm} /></ModalButton>
            </span>
          )}
        </div>
      </div>

      <h2 className="h3">Familienpost</h2>
      <div className="list">
        <div className="row-item">
          <span>{ns.on ? `Zettel bleiben bis zum Lesen, höchstens ${ns.days} ${ns.days === 1 ? "Tag" : "Tage"}` : "Aus"}</span>
          <small className="hint">{ns.phrases.length ? `${ns.phrases.length} ${ns.phrases.length === 1 ? "fertiger Satz" : "fertige Sätze"}` : "Noch keine fertigen Sätze"}</small>
          {ctx.canEdit && <span style={{ marginLeft: "auto" }}><ModalButton label="Ändern" title="Familienpost" className="btn small"><NoteSettingsForm settings={ns} /></ModalButton></span>}
        </div>
      </div>
    </>
  );
}

async function BackupSection() {
  const bs = getBackupSettings(), up = await dirResponds(backupDir());
  const { files, error } = up ? listBackups() : { files: [], error: "Der Sicherungsordner antwortet nicht." };
  const target = up ? checkTarget() : { ok: false, sameDisk: false, message: "Das Netzlaufwerk antwortet nicht. Bitte prüfen, ob es erreichbar und eingebunden ist." };
  const size = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
  const dmy = (d: string) => `${d.slice(8)}.${d.slice(5, 7)}.${d.slice(0, 4)}`;
  return (
    <>
      <h2 className="h3">Datensicherung</h2>
      <div className="list">
        <div className="row-item" data-backup-status>
          <span>{bs.enabled ? `Täglich um ${bs.at} Uhr, die letzten ${bs.keep} bleiben` : "Automatische Sicherung aus"}</span>
          {bs.lastAt && <small className="hint" style={bs.lastOk === false ? { color: "var(--danger, #b3261e)" } : undefined}>Zuletzt {bs.lastAt}: {bs.lastMsg}</small>}
          {!target.ok && <small className="hint" style={{ color: "var(--danger, #b3261e)" }}>{target.message}</small>}
          {target.ok && target.sameDisk && <small className="hint" style={{ color: "var(--danger, #b3261e)" }}>Der Sicherungsordner liegt auf demselben Datenträger wie die Daten. Das schützt nicht vor einem Defekt. Bitte ein Netzlaufwerk oder einen anderen Datenträger angeben.</small>}
          <span style={{ marginLeft: "auto", display: "flex", gap: ".4rem" }}>
            <BackupNowButton />
            <ModalButton label="Ändern" title="Datensicherung" className="btn small"><BackupSettingsForm enabled={bs.enabled} at={bs.at} keep={bs.keep} /></ModalButton>
          </span>
        </div>
        {error && <div className="row-item"><small className="hint">{error}</small></div>}
        {files.map((f) => (
          <div className="row-item" key={f.name} data-backup-file={f.name}>
            <span>{dmy(f.date)}, {f.time} Uhr{f.safety ? " (Sicherheitskopie vor einer Wiederherstellung)" : ""}</span>
            <small className="hint">{size(f.size)}</small>
            <span style={{ marginLeft: "auto" }}><RestoreButton name={f.name} label={`${dmy(f.date)}, ${f.time} Uhr`} /></span>
          </div>
        ))}
        {!error && files.length === 0 && <div className="row-item"><small className="hint">Noch keine Sicherung vorhanden.</small></div>}
      </div>
    </>
  );
}
