import { ApiTokenControls } from "./ApiTokenControls";
import { apiTokenInfo } from "@/lib/api-token";

export function ApiSection({ tz }: { tz: string }) {
  const info = apiTokenInfo();
  const when = (ms: number) => new Date(ms).toLocaleString("de-DE", { timeZone: tz, dateStyle: "medium", timeStyle: "short" });
  return (
    <>
      <h2 className="h3" id="homeassistant">Home Assistant</h2>
      <div className="list">
        <div className="row-item">
          <span>{info ? `Schlüssel aktiv seit ${when(info.created)}` : "Kein Zugangsschlüssel"}</span>
          <small className="hint">
            {info ? (info.used ? `Zuletzt benutzt: ${when(info.used)}` : "Noch nicht benutzt.") : "Damit kann Home Assistant Aufgaben anlegen und abhaken, den Tagesüberblick lesen und den Ruhemodus am Wanddisplay schalten."}
          </small>
          {info && !info.display && <small className="hint">Dieser Schlüssel darf nur {info.check ? "Aufgaben anlegen, abhaken und lesen" : info.read ? "Aufgaben anlegen und lesen" : "Aufgaben anlegen"}. Für alles Weitere (auch den Ruhemodus) einen neuen erzeugen.</small>}
          <ApiTokenControls exists={!!info} />
        </div>
      </div>
    </>
  );
}
