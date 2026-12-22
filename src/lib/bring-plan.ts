// Reine Abgleich-Logik zwischen einer Heimathafen-Liste und einer Bring!-Liste (ohne Netzwerk, gut testbar).
// Bring! kennt "purchase" (zu kaufen) und "recently" (zuletzt gekauft). Unsere Entsprechung: offen / abgehakt.
// Bei gleichzeitigen Änderungen auf beiden Seiten gewinnt Bring!.

export type State = "purchase" | "recently";
export type LocalItem = {
  id: number; bringUuid: string | null; text: string; spec: string;
  checked: boolean; deleted: boolean; bringState: State | null; bringSpec?: string | null;
};
export type RemoteItem = { uuid: string; name: string; spec: string };

export type Push = {
  kind: "add" | "complete" | "remove";
  localId: number; uuid: string; name: string; spec: string;
  after: { bringState: State | null; bringSpec?: string; deleteLocal?: boolean };
};
export type Plan = {
  push: Push[]; // an Bring! senden, danach lokal übernehmen
  patch: { localId: number; set: { checked?: boolean; spec?: string; bringState?: State | null; bringSpec?: string } }[];
  insert: { text: string; spec: string; bringUuid: string }[];
  removeLocal: number[];
};

export function planSync(local: LocalItem[], purchase: RemoteItem[], recently: RemoteItem[], newUuid: () => string): Plan {
  const P = new Map(purchase.map((b) => [b.uuid, b]));
  const R = new Map(recently.map((b) => [b.uuid, b]));
  const known = new Set<string>();
  const plan: Plan = { push: [], patch: [], insert: [], removeLocal: [] };

  for (const l of local) {
    if (l.bringUuid) known.add(l.bringUuid);
    const bs: State | null = l.bringUuid ? (P.has(l.bringUuid) ? "purchase" : R.has(l.bringUuid) ? "recently" : null) : null;

    if (l.deleted) {
      if (l.bringUuid && bs) plan.push.push({ kind: "remove", localId: l.id, uuid: l.bringUuid, name: l.text, spec: l.spec, after: { bringState: null, deleteLocal: true } });
      else plan.removeLocal.push(l.id);
      continue;
    }

    if (!l.bringUuid) {
      if (l.checked) continue; // erledigte, nie übertragene Einträge bleiben lokal
      const uuid = newUuid();
      plan.push.push({ kind: "add", localId: l.id, uuid, name: l.text, spec: l.spec, after: { bringState: "purchase", bringSpec: l.spec } });
      continue;
    }

    if (bs === null && l.bringState === null) {
      // Uuid vergeben, aber Bring! hat den Eintrag noch nie bekommen
      if (!l.checked) plan.push.push({ kind: "add", localId: l.id, uuid: l.bringUuid, name: l.text, spec: l.spec, after: { bringState: "purchase", bringSpec: l.spec } });
      continue;
    }

    if (bs !== l.bringState) {
      // Bring! hat sich seit dem letzten Abgleich geändert
      if (bs === null) plan.removeLocal.push(l.id);
      else plan.patch.push({ localId: l.id, set: { checked: bs === "recently", bringState: bs, ...(bs === "purchase" ? { spec: P.get(l.bringUuid)!.spec, bringSpec: P.get(l.bringUuid)!.spec } : {}) } });
      continue;
    }

    const mine: State = l.checked ? "recently" : "purchase";
    if (mine !== bs) {
      plan.push.push({ kind: l.checked ? "complete" : "add", localId: l.id, uuid: l.bringUuid, name: l.text, spec: l.spec, after: { bringState: mine, bringSpec: l.spec } });
    } else if (bs === "purchase") {
      // Menge: wer hat sich seit dem letzten Abgleich geändert? Bei beiden gewinnt Bring!.
      const remote = P.get(l.bringUuid)!.spec, last = l.bringSpec ?? l.spec;
      if (remote !== last) plan.patch.push({ localId: l.id, set: { spec: remote, bringSpec: remote } });
      else if (l.spec !== last) plan.push.push({ kind: "add", localId: l.id, uuid: l.bringUuid, name: l.text, spec: l.spec, after: { bringState: "purchase", bringSpec: l.spec } });
    }
  }

  for (const b of purchase) if (!known.has(b.uuid)) plan.insert.push({ text: b.name, spec: b.spec, bringUuid: b.uuid });
  return plan;
}
