"use client";
import { useState } from "react";
import { useSafeTransition } from "@/lib/use-safe-transition";
import { refreshAiModels, saveAiSettings, testAi } from "@/app/ai-actions";
import { PROVIDERS, type Provider } from "@/lib/ai-core";
import type { AiSettings } from "@/lib/ai";
import { autoModel, findModel } from "@/lib/ai-models";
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
        <label className="check"><input type="checkbox" name="websearch" defaultChecked={s.websearch} /> Rezeptsuche im Web (etwa 3 Cent je Suche)</label>
        <p className="hint">Die Websuche läuft nicht über den EU-Endpunkt, auch wenn oben „Verarbeitung in der EU“ angehakt ist. Gesendet werden nur der Name des Gerichts und die Essensvorlieben.</p>
      </div>
      <div hidden={provider !== "claude"}>
        <p className="hint">Die Verarbeitung findet nicht zugesichert in der EU statt.</p>
      </div>
      {(["mistral", "claude"] as const).map((p) => <div key={p} hidden={provider !== p}><ModelSelect settings={s} provider={p} /></div>)}
      <Field label="Monatslimit in USD" hint="Ist es erreicht, wird bis zum Monatsende nichts mehr gesendet. Die Kosten sind geschätzt, maßgeblich ist die Rechnung des Anbieters.">
        <input type="text" inputMode="decimal" name="limit" defaultValue={String(s.limit).replace(".", ",")} />
      </Field>
    </ActionForm>
  );
}

function ModelSelect({ settings: s, provider }: { settings: AiSettings; provider: Provider }) {
  const { list } = s.models[provider], picked = s.pick[provider];
  const [value, setValue] = useState(findModel(list, picked)?.id ?? picked);
  const [busy, start] = useSafeTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const auto = autoModel(provider, list), autoInfo = findModel(list, auto);
  const gone = picked && list.length > 0 && !findModel(list, picked);
  return (
    <>
      <Field label="Modell" hint={list.length ? "Automatisch nimmt immer ein günstiges Modell. Bei „Preis unbekannt“ rechnet Heimathafen vorsichtshalber sehr teuer." : "Die Liste wird geladen, sobald ein Schlüssel gespeichert ist."}>
        <select name={`model_${provider}`} value={value} onChange={(e) => setValue(e.target.value)}>
          <option value="">Automatisch: {autoInfo?.label.replace(" (günstig)", "") ?? (provider === "claude" ? "Haiku" : "Mistral Small")}{autoInfo && !autoInfo.price ? ", Preis unbekannt" : ""}</option>
          {list.map((m) => <option key={m.id} value={m.id}>{m.label}{m.price ? "" : " – Preis unbekannt"}{m.deprecated ? " – läuft aus" : ""}</option>)}
          {picked && !findModel(list, picked) && <option value={picked}>{picked}{gone ? " – nicht mehr verfügbar" : ""}</option>}
        </select>
      </Field>
      {s.has[provider] && (
        <p>
          <button type="button" className="btn small" disabled={busy} onClick={() => start(async () => {
            const r = await refreshAiModels(provider);
            setMsg("error" in r ? r.error : `${r.found} passende Modelle gefunden.`);
          })}>{busy ? "Lade …" : "Modelle aktualisieren"}</button>{" "}
          {msg && <span className="hint" role="status">{msg}</span>}
        </p>
      )}
    </>
  );
}

export function AiTestButton() {
  const [busy, start] = useSafeTransition();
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
