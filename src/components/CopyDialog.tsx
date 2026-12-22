"use client";
import { useState } from "react";
import { useModalClose } from "./Modal";
import { copyMeals } from "@/app/meal-actions";
import { addDays, dowLabel, fmtDM, isoWeek, weekStart } from "@/lib/dates";

const SLOTS = [["breakfast", "Frühstück"], ["lunch", "Mittag"], ["dinner", "Abend"]] as const;

export function CopyDialog({ mode, fromDate, fromSlot }: { mode: "meal" | "day" | "week"; fromDate: string; fromSlot?: string }) {
  const close = useModalClose();
  const [toDate, setToDate] = useState(mode === "week" ? addDays(weekStart(fromDate), 7) : addDays(fromDate, 1));
  const [toSlot, setToSlot] = useState(fromSlot ?? "lunch");
  const [overwrite, setOverwrite] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  const fromWeek = weekStart(fromDate), toWeek = weekStart(toDate);
  const what = mode === "meal" ? `${SLOTS.find((s) => s[0] === fromSlot)?.[1] ?? ""} am ${dowLabel(fromDate)}, ${fmtDM(fromDate)}`
    : mode === "day" ? `alle Mahlzeiten vom ${dowLabel(fromDate)}, ${fmtDM(fromDate)}`
    : `alle Mahlzeiten der Woche ${fmtDM(fromWeek)} – ${fmtDM(addDays(fromWeek, 6))} (KW ${isoWeek(fromWeek)})`;

  async function submit() {
    setBusy(true);
    setError("");
    const r = await copyMeals({ mode, fromDate, fromSlot, toDate, toSlot: mode === "meal" ? toSlot : undefined, overwrite });
    setBusy(false);
    if ("error" in r) return setError(r.error);
    setDone(`${r.copied} kopiert${r.skipped ? `, ${r.skipped} übersprungen (Ziel schon belegt)` : ""}${r.replaced ? `, ${r.replaced} überschrieben` : ""}.`);
  }

  if (done) {
    return (
      <div>
        <p className="lead">{done}</p>
        <div className="actions"><button type="button" className="btn primary" onClick={close}>Fertig</button></div>
      </div>
    );
  }
  return (
    <div>
      <p className="copyinfo">Kopieren: {what}</p>
      <label className="field">
        <span className="lbl">{mode === "week" ? "In die Woche mit dem Datum" : "Ziel-Datum"}</span>
        <input type="date" value={toDate} onChange={(e) => e.target.value && setToDate(e.target.value)} />
        {mode === "week" && <small className="hint">Ziel: Woche {fmtDM(toWeek)} – {fmtDM(addDays(toWeek, 6))} (KW {isoWeek(toWeek)})</small>}
      </label>
      {mode === "meal" && (
        <label className="field">
          <span className="lbl">Mahlzeit</span>
          <select value={toSlot} onChange={(e) => setToSlot(e.target.value)}>
            {SLOTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
      )}
      <label className="check"><input type="checkbox" checked={overwrite} onChange={(e) => setOverwrite(e.target.checked)} /> Schon geplante Mahlzeiten im Ziel überschreiben (mit allen Gängen)</label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="actions">
        <button type="button" className="btn" onClick={close} disabled={busy}>Abbrechen</button>
        <button type="button" className="btn primary" onClick={submit} disabled={busy}>{busy ? "Einen Moment …" : "Kopieren"}</button>
      </div>
    </div>
  );
}
