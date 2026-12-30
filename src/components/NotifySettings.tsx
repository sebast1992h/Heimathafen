"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useSafeTransition } from "@/lib/use-safe-transition";
import { ActionForm } from "./ActionForm";
import { getPushKey, removePushSubscription, savePushSubscription, saveNotifyPrefs, sendTestPush } from "@/app/actions";

const LEADS: [number, string][] = [[0, "Aus"], [5, "5 Minuten vorher"], [15, "15 Minuten vorher"], [30, "30 Minuten vorher"], [60, "1 Stunde vorher"], [120, "2 Stunden vorher"], [1440, "1 Tag vorher"]];

function keyBytes(b64: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

type Env = { secure: boolean; supported: boolean; ios: boolean; standalone: boolean; permission: string; here: boolean };

export function NotifySettings({ remEventMin, remApprovals, isParent, devices }: { remEventMin: number; remApprovals: boolean; isParent: boolean; devices: string[] }) {
  const [env, setEnv] = useState<Env | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, start] = useSafeTransition();

  useEffect(() => {
    (async () => {
      const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
      let here = false;
      if (supported) { try { const reg = await navigator.serviceWorker.getRegistration("/"); here = !!(await reg?.pushManager.getSubscription()); } catch { /* egal */ } }
      const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      setEnv({
        secure: window.isSecureContext, supported, ios, here,
        standalone: window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true,
        permission: supported ? Notification.permission : "denied",
      });
    })();
  }, []);

  const enable = () => start(async () => {
    setMsg("");
    try {
      if (Notification.permission === "denied") { setMsg("Benachrichtigungen sind für diese Seite im Browser blockiert. Bitte in den Browser- oder Geräte-Einstellungen erlauben."); return; }
      const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { setMsg("Ohne Erlaubnis kann das Gerät keine Benachrichtigungen anzeigen."); return; }
      const key = keyBytes(await getPushKey());
      let old = await reg.pushManager.getSubscription();
      // Eine Anmeldung mit einem früheren Schlüssel taugt nicht mehr: dann neu anmelden
      const used = old?.options.applicationServerKey;
      if (old && used && String(new Uint8Array(used)) !== String(key)) { await old.unsubscribe(); old = null; }
      const sub = old ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
      const r = await savePushSubscription(sub.toJSON(), navigator.userAgent.replace(/\s+/g, " "));
      if ("error" in r) { setMsg(r.error); return; }
      setEnv((e) => e && { ...e, here: true, permission: "granted" });
      setMsg("Fertig. Dieses Gerät bekommt jetzt Benachrichtigungen.");
    } catch (e) {
      setMsg(`Das hat nicht geklappt: ${(e as Error).message || "unbekannter Fehler"}. Push braucht eine HTTPS-Adresse (oder localhost).`);
    }
  });
  const disable = () => start(async () => {
    const reg = await navigator.serviceWorker.getRegistration("/");
    const sub = await reg?.pushManager.getSubscription();
    if (sub) { await removePushSubscription(sub.endpoint); await sub.unsubscribe(); }
    setEnv((e) => e && { ...e, here: false });
    setMsg("Dieses Gerät bekommt keine Benachrichtigungen mehr.");
  });
  const test = () => start(async () => { const r = await sendTestPush(); setMsg("error" in r ? r.error : "Test gesendet. Gleich sollte eine Benachrichtigung erscheinen."); });

  return (
    <div className="notifybox">
      <div className="row-item" style={{ display: "grid", gap: ".6rem" }}>
        <b>Push auf diesem Gerät</b>
        {env === null ? <small className="hint">Prüfe …</small> : !env.secure ? (
          <small className="hint">Dieses Gerät erreicht Heimathafen über eine Adresse ohne HTTPS. Push funktioniert dann nicht, die Glocke oben aber schon. <Link href="/hilfe?t=mitteilungen">Mehr dazu</Link></small>
        ) : !env.supported || (env.ios && !env.standalone) ? (
          <small className="hint">{env.ios && !env.standalone ? "Auf dem iPhone und iPad: zuerst im Safari-Menü „Zum Home-Bildschirm“ wählen, dann die App vom Home-Bildschirm öffnen und hier aktivieren." : "Dieser Browser kann keine Push-Benachrichtigungen. Die Glocke oben funktioniert trotzdem."}</small>
        ) : (
          <>
            <small className="hint">{env.here ? "Dieses Gerät ist angemeldet." : env.permission === "denied" ? "Im Browser blockiert." : "Noch nicht aktiviert."}{devices.length > 0 && ` Angemeldete Geräte: ${devices.length}.`}</small>
            <div style={{ display: "flex", gap: ".5rem", flexWrap: "wrap" }}>
              {!env.here ? <button type="button" className="btn primary small" disabled={busy} onClick={enable}>Auf diesem Gerät aktivieren</button>
                : <button type="button" className="btn small" disabled={busy} onClick={disable}>Auf diesem Gerät ausschalten</button>}
              {devices.length > 0 && <button type="button" className="btn small" disabled={busy} onClick={test}>Test senden</button>}
            </div>
          </>
        )}
        {msg && <small role="status" className="hint">{msg}</small>}
      </div>
      <ActionForm action={saveNotifyPrefs} submitLabel="Speichern">
        <label className="field">
          <span className="lbl">Erinnerung an Termine</span>
          <select name="remEventMin" defaultValue={String(remEventMin)}>
            {LEADS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <small className="hint">Gilt für deine Termine und für Termine der ganzen Familie. Bei einzelnen Terminen kannst du das ändern.</small>
        </label>
        {isParent && <label className="check"><input type="checkbox" name="remApprovals" defaultChecked={remApprovals} /> Melden, wenn Aufgaben auf Freigabe warten oder ein Schatz angefragt wird</label>}
      </ActionForm>
    </div>
  );
}
