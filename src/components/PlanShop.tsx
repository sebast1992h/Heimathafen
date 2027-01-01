"use client";
import { useEffect, useState } from "react";
import { useModalClose } from "./Modal";
import { addPlanToList } from "@/app/meal-actions";
import { planShopping } from "@/app/suggest-actions";
import type { PlanItem } from "@/lib/meal-shop";
import type { ListOpt } from "@/lib/types";

/** Einkauf für mehrere Gerichte auf einmal: alles zusammengefasst, Vorhandenes abwählen. */
export function PlanShop({ source, lists, defaultListId }: { source: { ids?: number[]; days?: string[] }; lists: ListOpt[]; defaultListId: number | null }) {
  const close = useModalClose();
  const [data, setData] = useState<{ items: PlanItem[]; dishes: number; missing: string[] } | null>(null);
  const [listId, setListId] = useState(defaultListId ?? lists[0]?.id ?? 0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState("");
  const key = JSON.stringify(source);

  useEffect(() => {
    let current = true;
    planShopping(JSON.parse(key)).then((r) => {
      if (!current) return;
      if ("error" in r) setError(r.error);
      else setData(r);
    }).catch(() => current && setError("Das hat nicht geklappt. Bitte noch einmal versuchen."));
    return () => { current = false; };
  }, [key]);

  if (done) {
    return (
      <div className="donebox">
        <div className="big" aria-hidden>✅</div>
        <p className="lead">{done}</p>
        <div className="actions" style={{ justifyContent: "center" }}><button type="button" className="btn primary" onClick={close}>Fertig</button></div>
      </div>
    );
  }
  if (!data) return error ? <p className="form-error" role="alert">{error}</p> : <p className="hint">Einen Moment …</p>;

  const chosen = data.items.filter((i) => i.on);
  const toggle = (name: string) => setData({ ...data, items: data.items.map((i) => (i.name === name ? { ...i, on: !i.on } : i)) });
  async function submit() {
    setBusy(true);
    setError("");
    const r = await addPlanToList(listId, chosen);
    setBusy(false);
    if ("error" in r) return setError(r.error);
    const title = lists.find((l) => l.id === listId)?.title ?? "";
    setDone(`${r.added} ${r.added === 1 ? "Sache" : "Sachen"} auf „${title}“ gesetzt${r.skipped ? ` (${r.skipped} ${r.skipped === 1 ? "stand" : "standen"} schon drauf)` : ""}.`);
  }

  return (
    <div className="suggest">
      <p className="lead">Für {data.dishes} {data.dishes === 1 ? "Gericht" : "Gerichte"}. Wähle ab, was ihr schon habt.</p>
      <label className="field">
        <span className="lbl">Auf welche Liste?</span>
        <select value={listId} onChange={(e) => setListId(Number(e.target.value))}>
          {lists.map((l) => <option key={l.id} value={l.id}>{l.title}{l.linked ? " (Bring!)" : ""}</option>)}
        </select>
      </label>
      {data.items.map((i) => (
        <label key={i.name} className="srow">
          <input type="checkbox" checked={i.on} onChange={() => toggle(i.name)} />
          <span className="stext"><b>{i.name}{i.spec && ` · ${i.spec}`}</b><small>{i.dishes.join(", ")}</small></span>
        </label>
      ))}
      {data.missing.length > 0 && <p className="hint">Ohne hinterlegte Zutaten: {data.missing.join(", ")}.</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="stickyfoot">
        <button type="button" className="btn primary" disabled={busy || !chosen.length} onClick={submit}>
          {busy ? "Einen Moment …" : !chosen.length ? "Nichts ausgewählt" : `${chosen.length} ${chosen.length === 1 ? "Sache" : "Sachen"} auf die Liste`}
        </button>
      </div>
    </div>
  );
}
