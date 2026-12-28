import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { calendarSources, googleAccounts } from "@/db/schema";
import { ActionButton } from "./ActionForm";
import { GoogleCredsForm, GoogleSourcesForm, WriteTargetForm } from "./GoogleForms";
import { ModalButton } from "./Modal";
import { disconnectGoogle, refreshGoogleCalendars, syncGoogleNow } from "@/app/actions";
import type { Ctx } from "@/lib/auth";
import { accountCanWrite, getCredentials, getWriteTargets, redirectUri } from "@/lib/google";

export function GoogleSection({ ctx, flash }: { ctx: Ctx; flash: { ok?: boolean; error?: string } }) {
  const db = getDb();
  const creds = getCredentials();
  const accounts = db.select().from(googleAccounts).where(eq(googleAccounts.familyId, ctx.family.id)).all();
  const people = ctx.people.map((p) => ({ id: p.id, name: p.name, colorKey: p.colorKey, emoji: p.emoji, photoName: p.photoName }));
  const stamp = (t: number | null) =>
    t ? new Intl.DateTimeFormat("de-DE", { timeZone: ctx.tz, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(t) : null;
  const isAdmin = ctx.user.role === "admin";

  return (
    <>
      <h2 className="h3" id="google">Google-Kalender</h2>
      <div className="list">
        {flash.ok && <p className="flash">Google-Konto verbunden. Wähle jetzt die Kalender aus, die angezeigt werden sollen.</p>}
        {flash.error && <p className="flash err" role="alert">{flash.error}</p>}

        {!creds && (
          <div className="row-item">
            <span>Noch nicht eingerichtet</span>
            <small className="hint">Einmalig brauchst du eine Client-ID aus der Google Cloud Console.</small>
            {isAdmin && ctx.canEdit && (
              <span style={{ marginLeft: "auto" }}>
                <ModalButton label="Zugangsdaten eintragen" title="Google-Zugangsdaten" className="btn primary small"><GoogleCredsForm /></ModalButton>
              </span>
            )}
          </div>
        )}

        {accounts.map((a) => {
          const sources = db.select().from(calendarSources).where(eq(calendarSources.accountId, a.id)).orderBy(asc(calendarSources.name)).all();
          const active = sources.filter((s) => s.enabled);
          const last = Math.max(0, ...active.map((s) => s.lastSyncedAt ?? 0)) || null;
          const owner = ctx.people.find((p) => p.id === a.ownerUserId)?.name;
          return (
            <div className="row-item" key={a.id}>
              <span>{a.email}</span>
              <small className="hint">
                {owner ? `verbunden von ${owner}, ` : ""}{accountCanWrite(a) ? "Lesen und schreiben, " : "nur lesend, "}{active.length} von {sources.length} Kalendern aktiv{last ? `, Stand ${stamp(last)} Uhr` : ""}
              </small>
              {a.status === "reconnect" && <small className="form-error">Bitte neu verbinden. {a.lastError}</small>}
              {a.status !== "reconnect" && active.filter((s) => s.lastError).slice(0, 3).map((s) => <small className="form-error" key={s.id}>{s.name}: {s.lastError}</small>)}
              {!accountCanWrite(a) && ctx.canEdit && <a className="btn small" href="/api/google/connect">Schreibzugriff aktivieren</a>}
              {ctx.canEdit && (
                <span className="rowbtns">
                  <ModalButton label="Kalender auswählen" title={`Kalender von ${a.email}`} className="btn small">
                    <GoogleSourcesForm
                      accountId={a.id} people={people}
                      sources={sources.map((s) => ({ id: s.id, name: s.name, enabled: s.enabled, mode: s.mode, kind: s.kind, ownerUserId: s.ownerUserId, lastError: s.lastError }))}
                    />
                    <div className="actions" style={{ justifyContent: "flex-start" }}>
                      <ActionButton action={refreshGoogleCalendars.bind(null, a.id)} className="btn small" keepOpen>Kalenderliste neu laden</ActionButton>
                    </div>
                  </ModalButton>
                  <ActionButton action={syncGoogleNow.bind(null, a.id)} className="btn small" keepOpen>Jetzt abgleichen</ActionButton>
                  <ActionButton action={disconnectGoogle.bind(null, a.id)} className="btn danger small" confirm={`${a.email} wirklich trennen? Die Google-Termine verschwinden hier.`}>Trennen</ActionButton>
                </span>
              )}
            </div>
          );
        })}

        {creds && ctx.canEdit && (
          <div className="rowbtns" style={{ justifyContent: "flex-start" }}>
            <a className="btn primary small" href="/api/google/connect">{accounts.length ? "Weiteres Google-Konto verbinden" : "Google-Konto verbinden"}</a>
            {isAdmin && !creds.fromEnv && <ModalButton label="Zugangsdaten ändern" title="Google-Zugangsdaten" className="btn small"><GoogleCredsForm /></ModalButton>}
          </div>
        )}

        {(() => {
          const wt = getWriteTargets(ctx.family.id);
          return wt.targets.length > 1 && ctx.canEdit ? <WriteTargetForm targets={wt.targets} current={wt.defaultTarget} /> : null;
        })()}

        <details className="howto" open={!creds}>
          <summary>Einrichtung in der Google Cloud Console (einmalig)</summary>
          <ol>
            <li>Auf <b>console.cloud.google.com</b> ein Projekt anlegen und unter „APIs und Dienste“ die <b>Google Calendar API</b> aktivieren.</li>
            <li>In der „Google Auth Platform“ die App anlegen (Zielgruppe: Extern, Name und deine E-Mail). Danach unter „Zielgruppe“ auf <b>App veröffentlichen</b> klicken. Bleibt sie im Status „Testing“, läuft die Verbindung nach 7 Tagen ab.</li>
            <li>Unter „Clients“ einen Client vom Typ <b>Webanwendung</b> erstellen. Als autorisierte Weiterleitungs-URI eintragen: <code>{redirectUri()}</code></li>
            <li>Client-ID und Client-Secret hier eintragen.</li>
            <li>Heimathafen unter <code>{new URL(redirectUri()).origin}</code> öffnen (am Rechner, auf dem Docker läuft), anmelden und „Google-Konto verbinden“ wählen. Die Warnung „nicht verifiziert“ mit „Erweitert“ und „Weiter“ bestätigen. Heimathafen fragt Lese- und Schreibzugriff auf Termine an, damit neue Termine auch nach Google geschrieben werden können.</li>
          </ol>
        </details>
      </div>
    </>
  );
}
