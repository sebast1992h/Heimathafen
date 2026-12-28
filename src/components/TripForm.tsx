"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSafeTransition } from "@/lib/use-safe-transition";
import { useRouter } from "next/navigation";
import { findPlaces } from "@/app/actions";
import { archiveTrip, deleteTrip, previewTrip, saveTrip, type TripPreview } from "@/app/trip-actions";
import { ActionButton } from "./ActionForm";
import { Avatar } from "./Avatar";
import { Field } from "./Forms";
import { useModalClose } from "./Modal";
import { EmojiPicker } from "./Pickers";
import { Chips, TRAVEL_EMOJIS, type Meta } from "./TripGearParts";
import { colorVars } from "@/lib/colors";
import { addDays } from "@/lib/dates";
import type { Person } from "@/lib/types";

export type BagOpt = { id: number; name: string; emoji: string | null; userId: number | null };
export type TripFormOpts = { types: Meta[]; bags: BagOpt[]; people: Person[]; pets: Person[]; today: string; hasGear: boolean };
export type TripFormData = { id?: number; title: string; emoji: string; from: string; to: string; place: string; lat?: number | null; lon?: number | null; typeIds: number[]; bagIds: number[]; userIds: number[]; petIds: number[]; link?: string; copyFrom?: number; task?: { userIds: number[]; date: string; points: number } };

const names = (l: string[]) => { const u = [...new Set(l)]; return u.slice(0, 6).join(", ") + (u.length > 6 ? ` und ${u.length - 6} weitere` : ""); };

/** Ziel: freier Text, für Wettervorschläge einmal suchen und auswählen. */
function PlaceField({ place, lat, lon }: { place: string; lat: number | null; lon: number | null }) {
  const [q, setQ] = useState(place);
  const [spot, setSpot] = useState(lat !== null && lon !== null ? { lat, lon } : null);
  const [found, setFound] = useState<{ name: string; detail: string; lat: number; lon: number }[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, start] = useSafeTransition();
  const search = () => start(async () => {
    setMsg("");
    const r = await findPlaces(q);
    if ("error" in r) { setMsg(r.error); setFound([]); } else { setFound(r.places); if (!r.places.length) setMsg("Nichts gefunden. Oft hilft nur der Ortsname."); }
  });
  return (
    <Field label="Ziel (optional)" as="div" hint={spot ? "🌦️ Wettervorschläge erscheinen, sobald die Vorhersage bis zur Reise reicht." : "Für Wettervorschläge auf „Suchen“ tippen und den Ort auswählen. An den Wetterdienst gehen nur der Suchbegriff und die Koordinaten."}>
      <div className="placerow">
        <input name="place" maxLength={80} value={q} autoComplete="off" aria-label="Ziel" onChange={(e) => { setQ(e.target.value); setSpot(null); }} onKeyDown={(e) => { if (e.key === "Enter" && q.trim()) { e.preventDefault(); search(); } }} />
        <button type="button" className="btn" disabled={busy || !q.trim()} onClick={search}>{spot ? "✓" : "Suchen"}</button>
      </div>
      <input type="hidden" name="lat" value={spot?.lat ?? ""} /><input type="hidden" name="lon" value={spot?.lon ?? ""} />
      {found.length > 0 && <div className="chips">{found.map((p, i) => <button type="button" className="opt" key={i} onClick={() => { setQ(p.name); setSpot({ lat: p.lat, lon: p.lon }); setFound([]); }}>{p.name}{p.detail ? `, ${p.detail}` : ""}</button>)}</div>}
      {msg && <small className="form-error">{msg}</small>}
    </Field>
  );
}

/** Reise anlegen oder ändern, mit Vorschau dessen, was herauskommt. */
export function TripForm({ trip, opts, note }: { trip: TripFormData; opts: TripFormOpts; note?: string }) {
  const router = useRouter();
  const close = useModalClose();
  const ref = useRef<HTMLFormElement>(null);
  const seq = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [from, setFrom] = useState(trip.from);
  const [to, setTo] = useState(trip.to);
  const before = (d: string) => { if (!d) return ""; const b = addDays(d, -1); return b < opts.today ? opts.today : b; }; // Koffer packen: am Tag vor der Abreise
  const [taskDate, setTaskDate] = useState(trip.task?.date ?? before(trip.from));
  const [auto, setAuto] = useState(!trip.task || trip.task.date === before(trip.from) || !!note); // folgt der Abreise, bis jemand einen Tag wählt
  const kids = opts.people.filter((p) => p.role === "child");
  const [tasks, setTasks] = useState<number[]>(trip.task?.userIds ?? []);
  const [pre, setPre] = useState<TripPreview | null>(null);
  const [preErr, setPreErr] = useState("");
  const [err, setErr] = useState("");
  const [busy, start] = useSafeTransition();

  const look = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      if (!ref.current) return;
      const fd = new FormData(ref.current), my = ++seq.current;
      if (!fd.get("from") || !fd.get("to")) { setPre(null); setPreErr(""); return; }
      const r = await previewTrip(fd);
      if (my !== seq.current) return; // inzwischen wurde weiter geändert
      if ("error" in r) { setPre(null); setPreErr(r.error); } else { setPre(r.preview); setPreErr(""); }
    }, 250);
  }, []);
  useEffect(() => { if (auto) setTaskDate(before(from)); }, [auto, from]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { look(); return () => clearTimeout(timer.current); }, [look, from, to]);

  const who = (name: "userId" | "petId", list: Person[], on: number[]) => (
    <div className="chips">
      {list.map((p) => (
        <label className="opt who" key={p.id} style={colorVars(p.colorKey)}>
          <input type="checkbox" name={name} value={p.id} defaultChecked={on.includes(p.id)} /><Avatar p={p} size="sm" />{p.name}
        </label>
      ))}
    </div>
  );
  const u = pre?.update;
  return (
    <form ref={ref} onChange={look} onSubmit={(e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      setErr("");
      start(async () => {
        const r = await saveTrip(fd);
        if ("error" in r) { setErr(r.error); return; }
        close();
        if (!trip.id) router.push(`/listen/packen/${r.id}`);
      });
    }}>
      {trip.id && <input type="hidden" name="id" value={trip.id} />}
      {trip.link && <input type="hidden" name="link" value={trip.link} />}
      {trip.copyFrom && <input type="hidden" name="copyFrom" value={trip.copyFrom} />}
      {note && <div className="tripnote">{trip.copyFrom ? "🔁" : "📅"} {note}</div>}
      <Field label="Name"><input name="title" required maxLength={60} defaultValue={trip.title} placeholder="z. B. Ostsee" autoComplete="off" /></Field>
      <div className="row">
        <Field label="Von"><input type="date" name="from" required value={from} onChange={(e) => { setFrom(e.target.value); if (!to || to < e.target.value) setTo(e.target.value); }} /></Field>
        <Field label="Bis"><input type="date" name="to" required min={from || undefined} value={to} onChange={(e) => setTo(e.target.value)} /></Field>
      </div>
      <PlaceField place={trip.place} lat={trip.lat ?? null} lon={trip.lon ?? null} />
      <Field label="Art der Reise" as="div" hint={opts.types.length ? "Mehrere möglich. Die Grundausstattung ist immer dabei." : "Noch keine Reisearten. Sie werden unter „Vorlagen“ angelegt."}>
        <Chips name="typeId" multi options={opts.types.map((t) => ({ value: t.id, label: `${t.emoji ?? ""} ${t.name}`.trim() }))} value={trip.typeIds} />
      </Field>
      <Field label="Wer kommt mit?" as="div" hint={opts.pets.length ? "Bleibt ein Haustier bei einer Reise mit Übernachtung zu Hause, kommt „Tiersitter organisieren“ auf die Liste." : undefined}>
        {who("userId", opts.people, trip.userIds)}
        {opts.pets.length > 0 && who("petId", opts.pets, trip.petIds)}
      </Field>
      {opts.bags.length > 0 && (
        <Field label="Gepäckstücke" as="div"><Chips name="bagId" multi options={opts.bags.map((b) => ({ value: b.id, label: `${b.emoji ?? "🧳"} ${b.name}` }))} value={trip.bagIds} /></Field>
      )}
      {kids.length > 0 && (
        <fieldset className="ask">
          <legend>Aufgabe „Koffer packen“ anlegen für</legend>
          <div className="chips">
            {kids.map((p) => (
              <label className="opt who" key={p.id} style={colorVars(p.colorKey)}>
                <input type="checkbox" name="taskUser" value={p.id} checked={tasks.includes(p.id)} onChange={() => setTasks((t) => (t.includes(p.id) ? t.filter((x) => x !== p.id) : [...t, p.id]))} /><Avatar p={p} size="sm" />{p.name}
              </label>
            ))}
          </div>
          {tasks.length > 0 && (
            <div className="row" style={{ marginTop: ".7rem" }}>
              <Field label="Bis"><input type="date" name="taskDate" max={from || undefined} value={taskDate} onChange={(e) => { setTaskDate(e.target.value); setAuto(false); }} /></Field>
              <Field label="Punkte"><input type="number" name="taskPoints" min={0} max={100} defaultValue={trip.task?.points ?? 5} /></Field>
            </div>
          )}
          <small className="hint">Erledigt sich von selbst, sobald alles aus „Einpacken“ abgehakt ist. Danach Freigabe wie gewohnt.</small>
        </fieldset>
      )}
      <details className="tripmore">
        <summary>Symbol ändern</summary>
        <EmojiPicker name="emoji" defaultValue={trip.emoji} first={TRAVEL_EMOJIS} />
      </details>
      <div className="trippre" aria-live="polite">
        {!opts.hasGear ? "Es gibt noch keine Vorlagen, die Liste startet leer. Unter „Vorlagen“ kannst du die Startvorlage übernehmen."
          : preErr ? preErr
          : !pre ? "Wähle Zeitraum und Mitreisende, dann siehst du hier, was herauskommt."
          : u ? (u.add.length + u.qty + u.remove.length === 0 ? "An der Packliste ändert sich dadurch nichts." : (
            <>
              {u.add.length > 0 && <span>➕ <b>{u.add.length} neu:</b> {names(u.add)}</span>}
              {u.qty > 0 && <span>🔢 <b>{u.qty}</b> {u.qty === 1 ? "Menge wird" : "Mengen werden"} angepasst</span>}
              {u.remove.length > 0 && <span>➖ <b>{u.remove.length} entfallen:</b> {names(u.remove)}</span>}
              <small>Abgehaktes, selbst Ergänztes und von Hand Geändertes bleibt.</small>
            </>
          ))
          : <span>Ergibt <b>{pre.total} Einträge</b>: {pre.before} vorher erledigen, {pre.pack} einpacken, {pre.last} kurz vor Abfahrt{pre.copied > 0 && <>, dazu <b>{pre.copied}</b> selbst Ergänzte{pre.copied === 1 ? "r" : ""} von damals</>}</span>}
      </div>
      {err && <p className="form-error" role="alert">{err}</p>}
      <div className="actions">
        {trip.id && <ActionButton action={async () => { const r = await deleteTrip(trip.id!); if ("ok" in r) router.push("/listen/packen"); return r; }} className="btn danger" confirm={`Packliste „${trip.title}“ mit allen Einträgen löschen?`}>Löschen</ActionButton>}
        {trip.id && <ActionButton action={() => archiveTrip(trip.id!, true)} className="btn" confirm={`Packliste „${trip.title}“ ins Archiv legen? Offene Aufgaben „Koffer packen“ entfallen.`}>Archivieren</ActionButton>}
        <button className="btn primary" disabled={busy}>{busy ? "Einen Moment …" : trip.id ? "Speichern" : "Packliste anlegen"}</button>
      </div>
    </form>
  );
}
