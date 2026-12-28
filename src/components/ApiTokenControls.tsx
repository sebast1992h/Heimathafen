"use client";
import { useState } from "react";
import { useSafeTransition } from "@/lib/use-safe-transition";
import { newApiToken, removeApiToken } from "@/app/api-token-actions";

/** Schlüssel erzeugen und widerrufen. Der Schlüssel ist nur direkt nach dem Erzeugen sichtbar. */
export function ApiTokenControls({ exists }: { exists: boolean }) {
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useSafeTransition();
  const create = () => {
    if (exists && !window.confirm("Neuen Schlüssel erzeugen? Der bisherige funktioniert dann nicht mehr.")) return;
    start(async () => {
      const r = await newApiToken();
      if ("error" in r) setError(r.error); else { setToken(r.token); setError(null); }
    });
  };
  const revoke = () => {
    if (!window.confirm("Schlüssel widerrufen? Home Assistant kann dann nicht mehr auf Heimathafen zugreifen.")) return;
    start(async () => {
      const r = await removeApiToken();
      if ("error" in r) setError(r.error); else { setToken(null); setError(null); }
    });
  };
  return (
    <>
      <span className="rowbtns">
        <button type="button" className={`btn small${exists ? "" : " primary"}`} onClick={create} disabled={pending}>{exists ? "Neuer Schlüssel" : "Schlüssel erzeugen"}</button>
        {exists && <button type="button" className="btn small" onClick={revoke} disabled={pending}>Widerrufen</button>}
      </span>
      {token && (
        <div className="tokenbox">
          <p><b>Jetzt kopieren.</b> Der Schlüssel wird nur dieses eine Mal angezeigt.</p>
          <input readOnly value={token} aria-label="Zugangsschlüssel" onFocus={(e) => e.currentTarget.select()} />
        </div>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
    </>
  );
}
