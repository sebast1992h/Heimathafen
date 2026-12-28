"use client";
import { unstable_rethrow } from "next/navigation";
import { useCallback, useTransition } from "react";

export const FAIL_EVENT = "hh-fail";
export const OFFLINE_TEXT = "Heimathafen ist gerade nicht erreichbar. Deine Eingabe ist noch da, bitte gleich noch einmal versuchen.";
const BROKEN_TEXT = "Das hat nicht geklappt. Bitte noch einmal versuchen oder die Seite neu laden.";

/**
 * Wie useTransition, aber ein Fehler beim Aufruf (Server nicht erreichbar, Absturz der Aktion) reißt nicht die Seite weg:
 * das Formular bleibt mit seiner Eingabe stehen und es erscheint eine Meldung.
 */
export function useSafeTransition(): [boolean, (fn: () => void | Promise<void>) => void] {
  const [pending, start] = useTransition();
  const safe = useCallback((fn: () => void | Promise<void>) => {
    start(async () => {
      try {
        await fn();
      } catch (e) {
        unstable_rethrow(e); // Weiterleitungen gehören Next
        console.error(e);
        const offline = !navigator.onLine || e instanceof TypeError;
        window.dispatchEvent(new CustomEvent(FAIL_EVENT, { detail: offline ? OFFLINE_TEXT : BROKEN_TEXT }));
      }
    });
  }, []);
  return [pending, safe];
}
