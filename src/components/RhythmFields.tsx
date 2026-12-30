"use client";
import { useState } from "react";
import { DAY_SHORT, dowLabel, fmtDM, isDate } from "@/lib/dates";
import { nextDates } from "@/lib/rules";
import { MAX, parseRhythm } from "@/lib/rhythm";
import { Field } from "./Forms";

type Chore = { days: string; startsOn: string; repeatUnit?: string; repeatEvery?: number; monthRule?: string; onceDate?: string | null };

/** Eigene Abstände („Andere …“), mit Vorschau der nächsten Termine. Täglich und wöchentlich wählt das Aufgabenformular selbst. */
export function RhythmFields({ chore, today }: { chore?: Chore; today: string }) {
  const month = chore?.repeatUnit === "month";
  const every0 = chore?.repeatEvery ?? 1;
  const rhythmic = !chore?.onceDate && (month || every0 > 1);
  const [kind, a, b] = (chore?.monthRule || `day:${Number(today.slice(8))}`).split(":");
  const [choice, setChoice] = useState(!rhythmic ? "w2" : month && every0 === 1 ? "m1" : !month && every0 === 2 ? "w2" : "custom");
  const [every, setEvery] = useState(String(rhythmic ? every0 : 3));
  const [unit, setUnit] = useState<keyof typeof MAX>(rhythmic ? ((chore?.repeatUnit ?? "week") as keyof typeof MAX) : "day");
  const [days, setDays] = useState<string[]>((chore?.days ?? "").split(",").filter(Boolean));
  const [mode, setMode] = useState(kind === "nth" ? "nth" : "day");
  const [monthDay, setMonthDay] = useState(kind === "day" ? a : String(Number(today.slice(8))));
  const [nth, setNth] = useState(kind === "nth" ? a : "1");
  const [weekday, setWeekday] = useState(kind === "nth" ? b : "6");
  const [from, setFrom] = useState(rhythmic ? chore!.startsOn : today);
  const monthly = choice === "m1" || (choice === "custom" && unit === "month");

  const fd = new FormData();
  Object.entries({ rhythm: choice, every, unit, monthMode: mode, monthDay, nth, weekday, from }).forEach(([k, v]) => fd.set(k, v));
  const r = parseRhythm(fd, today);
  const next = r && typeof r !== "string" && isDate(from)
    ? nextDates({ ...r, startsOn: r.from, days: r.repeatUnit !== "week" ? "" : [...days].sort().join(",") }, r.from > today ? r.from : today, 3)
    : [];

  return (
    <>
      <Field label="Rhythmus">
        <select name="rhythm" value={choice} onChange={(e) => setChoice(e.target.value)}>
          <option value="w2">Alle 2 Wochen</option>
          <option value="m1">Jeden Monat</option>
          <option value="custom">Anderer Abstand</option>
        </select>
      </Field>
      {choice === "custom" && (
        <Field label="Alle" as="div">
          <div className="row">
            <input type="number" name="every" min={1} max={MAX[unit][0]} value={every} onChange={(e) => setEvery(e.target.value)} aria-label="Abstand" style={{ width: "6rem" }} />
            <select name="unit" value={unit} onChange={(e) => setUnit(e.target.value as keyof typeof MAX)} aria-label="Einheit">
              <option value="day">Tage</option>
              <option value="week">Wochen</option>
              <option value="month">Monate</option>
            </select>
          </div>
        </Field>
      )}
      {choice === "custom" && unit === "day" ? null : !monthly ? (
        <Field label="An welchen Tagen" as="div" hint="Nichts gewählt: der Wochentag von „Ab wann“.">
          <div className="chips">
            {DAY_SHORT.map((d, i) => (
              <label className="opt" key={d}>
                <input type="checkbox" name="day" value={i + 1} checked={days.includes(String(i + 1))} onChange={(e) => setDays(e.target.checked ? [...days, String(i + 1)] : days.filter((x) => x !== String(i + 1)))} />{d}
              </label>
            ))}
          </div>
        </Field>
      ) : (
        <>
          <Field label="Wann im Monat" as="div">
            <div className="chips">
              <label className="opt"><input type="radio" name="monthMode" value="day" checked={mode === "day"} onChange={() => setMode("day")} />Am Datum</label>
              <label className="opt"><input type="radio" name="monthMode" value="nth" checked={mode === "nth"} onChange={() => setMode("nth")} />Am Wochentag</label>
            </div>
          </Field>
          {mode === "day" ? (
            <Field label="Tag im Monat">
              <select name="monthDay" value={monthDay} onChange={(e) => setMonthDay(e.target.value)}>
                {Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}.</option>)}
                <option value="last">Letzter Tag</option>
              </select>
            </Field>
          ) : (
            <Field label="Welcher Wochentag" as="div">
              <div className="row">
                <select name="nth" value={nth} onChange={(e) => setNth(e.target.value)} aria-label="Der wievielte">
                  {[["1", "1."], ["2", "2."], ["3", "3."], ["4", "4."], ["-1", "letzter"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
                <select name="weekday" value={weekday} onChange={(e) => setWeekday(e.target.value)} aria-label="Wochentag">
                  {DAY_SHORT.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}
                </select>
              </div>
            </Field>
          )}
        </>
      )}
      <Field label="Ab wann"><input type="date" name="from" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
      {next.length > 0 && <p className="hint nextdates" aria-live="polite">Nächste Termine: {next.map((d) => `${dowLabel(d)} ${fmtDM(d)}`).join(" · ")}</p>}
    </>
  );
}
