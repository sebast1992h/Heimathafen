"use client";

import { saveEffectSettings } from "@/app/actions";
import { AUDIENCES, EFFECTS, type EffectSettings } from "@/lib/effects-core";
import { ActionForm } from "./ActionForm";

export function EffectSettingsForm({ settings }: { settings: EffectSettings }) {
  return (
    <ActionForm action={saveEffectSettings} submitLabel="Speichern">
      <table className="fxtable">
        <thead><tr><th>Effekt</th>{AUDIENCES.map(([a, label]) => <th key={a}>{label}</th>)}</tr></thead>
        <tbody>
          {EFFECTS.map(([k, label]) => (
            <tr key={k}>
              <th scope="row">{label}</th>
              {AUDIENCES.map(([a, who]) => <td key={a}><label><input type="checkbox" name={`${k}.${a}`} defaultChecked={settings[k][a]} aria-label={`${label}: ${who}`} /></label></td>)}
            </tr>
          ))}
        </tbody>
      </table>
      <small className="hint">„Eltern“ und „Kinder“ meint die eigenen Geräte. Bei „Bewegung reduzieren“ bleibt alles still.</small>
    </ActionForm>
  );
}
