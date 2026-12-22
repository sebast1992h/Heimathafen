"use client";
import { useState } from "react";
import { ModalShell } from "./Modal";

/** Wetter in der Kopfzeile; Antippen zeigt die ganze Empfehlung. */
export function WeatherChip({ emoji, temp, text, range, clothing, place }: { emoji: string; temp: number; text: string; range: string; clothing: string; place: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="wchip" onClick={() => setOpen(true)} aria-label={`Wetter heute: ${temp} Grad, ${text}. Anziehen: ${clothing}`}>
        <span className="we">{emoji}</span>
        <b>{temp}°</b>
        <span className="wc">👕 {clothing}</span>
      </button>
      {open && (
        <ModalShell title={place ? `Wetter heute in ${place}` : "Wetter heute"} onClose={() => setOpen(false)}>
          <div className="wdetail">
            <p className="wbig"><span>{emoji}</span> {temp}°</p>
            <p>{text} · {range}</p>
            <p className="wwear">👕 {clothing}</p>
          </div>
        </ModalShell>
      )}
    </>
  );
}
