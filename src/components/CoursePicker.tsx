"use client";
import { useState } from "react";
import { COURSES } from "@/lib/courses";

/** Gang wählen: die vier üblichen oder ein eigener Name. */
export function CoursePicker({ value, onChange, onCommit }: { value: string; onChange: (v: string) => void; onCommit?: (v: string) => void }) {
  const [own, setOwn] = useState(!(COURSES as readonly string[]).includes(value));
  const choose = (v: string) => { setOwn(false); onChange(v); onCommit?.(v); };
  return (
    <fieldset className="ask">
      <legend>Gang</legend>
      <div className="chips">
        {COURSES.map((c) => (
          <label key={c} className="opt"><input type="radio" name="course" checked={!own && value === c} onChange={() => choose(c)} />{c}</label>
        ))}
        <label className="opt"><input type="radio" name="course" checked={own} onChange={() => { setOwn(true); onChange(""); }} />Eigener</label>
      </div>
      {own && (
        <input
          value={value} maxLength={30} autoFocus={value === ""} placeholder="z. B. Salat" aria-label="Name des Gangs" style={{ marginTop: ".5rem" }}
          onChange={(e) => onChange(e.target.value)} onBlur={(e) => e.target.value.trim() && onCommit?.(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }}
        />
      )}
    </fieldset>
  );
}
