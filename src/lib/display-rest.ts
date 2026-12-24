import { deleteSetting, getSetting, setSetting } from "./settings";

// Ruhemodus von außen (Home Assistant): gespeichert wird, seit wann er an ist.
// Geschrieben wird nur bei einem Wechsel, denn jede Änderung lädt alle offenen Geräte neu.
export const restSince = (): number | null => Number(getSetting("display_rest")) || null;

export function setRest(on: boolean): number | null {
  const since = restSince();
  if (on && !since) setSetting("display_rest", String(Date.now()));
  if (!on && since) deleteSetting("display_rest");
  return restSince();
}

/** Berührung am Display: nur die Ruhe beenden, die dort zu sehen war, keine inzwischen neu eingeschaltete. */
export function endRest(seen: number) {
  if (restSince() === seen) deleteSetting("display_rest");
}

export const restState = () => {
  const since = restSince();
  return { ruhe: since !== null, seit: since === null ? null : new Date(since).toISOString() };
};
