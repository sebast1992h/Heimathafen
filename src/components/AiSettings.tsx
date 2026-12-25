"use client";
import { useState, useTransition } from "react";
import { saveAiSettings, testAi } from "@/app/ai-actions";
import { MODELS, PROVIDERS, type Provider } from "@/lib/ai-core";
import type { AiSettings } from "@/lib/ai";
import { ActionForm } from "./ActionForm";
import { Field } from "./Forms";

export function AiSettingsForm({ settings: s }: { settings: AiSettings }) {
  const [provider, setProvider] = useState<Provider>(s.provider);
  return (
    <ActionForm action={saveAiSettings} submitLabel="Speichern">
      <label className="check"><input type="checkbox" name="on" defaultChecked={s.on} /> Erfassen mit KI einschalten</label>
      <Field label="Anbieter" as="div">
        <div className="chips">
          {(Object.keys(PROVIDERS) as Provider[]).map((p) => (
            <label className="opt" key={p}><input type="radio" name="provider" value={p} checked={provider === p} onChange={() => setProvider(p)} />{PROVIDERS[p]}</label>
          ))}
        </div>
      </Field>
      {(["mistral", "claude"] as const).map((p) => (
        <div key={p} hidden={provider !== p}>
          <Field label={`API-Schlüssel ${PROVIDERS[p]}`} hint={s.has[p] ? "Ein Schlüssel ist gespeichert. Leer lassen, um ihn zu behalten." : "Aus deinem API-Konto beim Anbieter."}>
            <input type="password" name={`key_${p}`} autoComplete="off" />
          </Field>
          {s.has[p] && <label className="check"><input type="checkbox" name={`remove_${p}`} /> Gespeicherten Schlüssel löschen</label>}
        </div>
      ))}
      <div hidden={provider !== "mistral"}>
        <label className="check"><input type="checkbox" name="eu" defaultChecked={s.eu} /> Verarbeitung in der EU (10 % Aufpreis)</label>
        <p className="hint">Wichtig: Schalte im Mistral-Konto das Training mit deinen Daten ab. Heimathafen kann das nicht prüfen.</p>
      </div>
      <div hidden={provider !== "claude"}>
        <Field label="Modell">
          <select name="claudeModel" defaultValue={s.claudeModel}>
            {Object.entries(MODELS).filter(([, m]) => m.provider === "claude").map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
          </select>
        </Field>
        <p className="hint">Die Verarbeitung findet nicht zugesichert in der EU statt.</p>
      </div>
      <Field label="Monatslimit in USD" hint="Ist es erreicht, wird bis zum Monatsende nichts mehr gesendet. Die Kosten sind geschätzt, maßgeblich ist die Rechnung des Anbieters.">
        <input type="text" inputMode="decimal" name="limit" defaultValue={String(s.limit).replace(".", ",")} />
      </Field>
    </ActionForm>
  );
}

export function AiTestButton() {
  const [busy, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <>
      <button type="button" className="btn small" disabled={busy} onClick={() => start(async () => {
        const r = await testAi();
        setMsg("error" in r ? { ok: false, text: r.error } : { ok: true, text: "Verbindung funktioniert." });
      })}>{busy ? "Teste …" : "Verbindung testen"}</button>
      {msg && <span className={msg.ok ? "hint" : "form-error"} role="status">{msg.text}</span>}
    </>
  );
}
