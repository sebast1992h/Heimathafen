"use client";
import { useState } from "react";
import { useModalClose } from "./Modal";
import { copyMeals } from "@/app/meal-actions";
import { addDays, dowLabel, fmtDM, isoWeek, weekStart } from "@/lib/dates";

const SLOTS = [["breakfast", "Frühstück", "☀️"], ["lunch", "Mittag", "🍽️"], ["dinner", "Abend", "🌙"]] as const;

export function CopyDialog({ mode, fromDate, fromSlot, counts = {} }: {
  mode: "meal" | "day" | "week"; fromDate: string; fromSlot?: string;
  /** Gerichte je Mahlzeit in der Quelle (Tag oder Woche) */
  counts?: Record<string, number>;
}) {
  const close = useModalClose();
  const [toDate, setToDate] = useState(mode === "week" ? addDays(weekStart(fromDate), 7) : addDays(fromDate, 1));
  const [toSlot, setToSlot] = useState(fromSlot ?? "lunch");
  const [overwrite, setOverwrite] = useState(false);
  const [slots, setSlots] = useState<string[]>(SLOTS.map((s) => s[0]));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  const fromWeek = weekStart(fromDate), toWeek = weekStart(toDate);
  const what = mode === "meal" ? `${SLOTS.find((s) => s[0] === fromSlot)?.[1] ?? ""} am ${dowLabel(fromDate)}, ${fmtDM(fromDate)}`
    : mode === "day" ? `${dowLabel(fromDate)}, ${fmtDM(fromDate)}`
    : `Woche ${fmtDM(fromWeek)} – ${fmtDM(addDays(fromWeek, 6))} (KW ${isoWeek(fromWeek)})`;
  const chosen = slots.reduce((n, k) => n + (counts[k] ?? 0), 0);
  const label = mode === "meal" ? "Kopieren" : !slots.length ? "Bitte eine Mahlzeit wählen"
    : !chosen ? "Nichts zum Kopieren" : `${chosen} ${chosen === 1 ? "Gericht" : "Gerichte"} kopieren`;

  async function submit() {
    setBusy(true);
    setError("");
    const r = await copyMeals({ mode, fromDate, fromSlot, toDate, toSlot: mode === "meal" ? toSlot : undefined, slots: mode === "meal" ? undefined : slots, overwrite });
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
      {mode !== "meal" && (
        <div className="field" role="group" aria-label="Was kopieren?">
          <span className="lbl">Was kopieren?</span>
          <div className="slotpick">
            {SLOTS.map(([k, l, icon]) => (
              <button type="button" key={k} aria-pressed={slots.includes(k)} onClick={() => setSlots(slots.includes(k) ? slots.filter((x) => x !== k) : [...slots, k])}>
                <span aria-hidden="true">{icon}</span>
                <b>{l}</b>
                <small>{counts[k] ?? 0} {counts[k] === 1 ? "Gericht" : "Gerichte"}</small>
              </button>
            ))}
          </div>
        </div>
      )}
      <label className="check"><input type="checkbox" checked={overwrite} onChange={(e) => setOverwrite(e.target.checked)} /> Schon geplante Mahlzeiten im Ziel überschreiben (mit allen Gängen)</label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="actions">
        <button type="button" className="btn" onClick={close} disabled={busy}>Abbrechen</button>
        <button type="button" className="btn primary" onClick={submit} disabled={busy || (mode !== "meal" && !chosen)}>{busy ? "Einen Moment …" : label}</button>
      </div>
    </div>
  );
}
