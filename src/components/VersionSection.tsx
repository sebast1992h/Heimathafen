import { checkUpdateNow, saveUpdateCheck } from "@/app/update-actions";
import { ActionButton } from "./ActionForm";
import { updateInfo } from "@/lib/update-check";
import { releaseUrl, REPO, versionLabel } from "@/lib/version";

export function VersionSection({ tz }: { tz: string }) {
  const u = updateInfo();
  const when = (ms: number) => new Date(ms).toLocaleString("de-DE", { timeZone: tz, dateStyle: "medium", timeStyle: "short" });
  return (
    <>
      <h2 className="h3">Version</h2>
      <div className="list">
        <div className="row-item" data-version>
          <span>Heimathafen {versionLabel()}</span>
          <small className="hint"><a href={`https://github.com/${REPO}/releases`} target="_blank" rel="noreferrer">Was ist neu?</a></small>
        </div>
        {u.newer && (
          <div className="row-item" data-update>
            <span>🎉 Neue Version {u.newer} verfügbar</span>
            <small className="hint">
              <a href={releaseUrl(u.newer)} target="_blank" rel="noreferrer">Änderungen ansehen</a>. Mit dem fertigen Image aktualisierst du so:{" "}
              <code>docker compose -f docker-compose.image.yml pull && docker compose -f docker-compose.image.yml up -d</code>
            </small>
          </div>
        )}
        <div className="row-item">
          <span>{u.on ? "Hinweis auf neue Versionen ist an" : "Hinweis auf neue Versionen ist aus"}</span>
          <small className="hint">
            {u.on
              ? u.failed ? "Letzte Prüfung fehlgeschlagen: GitHub war nicht erreichbar." : u.checkedAt ? `Zuletzt geprüft: ${when(u.checkedAt)}${u.newer ? "" : ", kein neueres Release"}.` : "Noch nicht geprüft."
              : "Ist er an, fragt Heimathafen einmal am Tag bei GitHub nach dem neuesten Release. Dabei sieht GitHub die Internet-Adresse deines Anschlusses, sonst wird nichts übertragen."}
          </small>
          <span style={{ marginLeft: "auto", display: "flex", gap: ".4rem" }}>
            {u.on && <ActionButton action={checkUpdateNow} className="btn small" keepOpen>Jetzt prüfen</ActionButton>}
            <ActionButton action={saveUpdateCheck.bind(null, !u.on)} className={`btn small${u.on ? "" : " primary"}`} keepOpen>{u.on ? "Ausschalten" : "Einschalten"}</ActionButton>
          </span>
        </div>
      </div>
    </>
  );
}
