"use client";
import { useState } from "react";
import { createPortal } from "react-dom";
import { unlock } from "@/app/actions";
import { useSafeTransition } from "@/lib/use-safe-transition";
import { ModalShell } from "./Modal";

/** Die 2 Minuten nach der PIN sind um, während noch ein Formular offen ist: nachfragen, statt die Eingaben zu verlieren. */
export function PinPrompt({ onUnlocked, onClose }: { onUnlocked: () => void; onClose: () => void }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useSafeTransition();
  const go = () => {
    if (!pin) return;
    setError("");
    start(async () => {
      const fd = new FormData();
      fd.set("pin", pin);
      const r = await unlock(fd);
      if ("error" in r) { setError(r.error); setPin(""); } else onUnlocked();
    });
  };
  // Kein <form>: der Dialog gehört zu einem anderen Formular, dessen Absenden er sonst auslösen würde
  return createPortal(
    <ModalShell title="PIN noch einmal eingeben" onClose={onClose}>
      <p className="lead">Das Display hat sich wieder gesperrt. Deine Eingaben sind noch da und werden danach gleich gespeichert.</p>
      <label className="field">
        <span className="lbl">PIN</span>
        <input type="password" inputMode="numeric" autoFocus autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); go(); } }} />
      </label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="actions"><button type="button" className="btn primary" disabled={pending || !pin} onClick={go}>{pending ? "Einen Moment …" : "Entsperren und speichern"}</button></div>
    </ModalShell>,
    document.body,
  );
}
