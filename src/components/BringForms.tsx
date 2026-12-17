"use client";
import { ActionForm } from "./ActionForm";
import { connectBring, linkBringList } from "@/app/actions";

export function BringConnectForm() {
  return (
    <ActionForm action={connectBring} submitLabel="Verbinden">
      <p className="lead">
        Melde dich mit deinem Bring!-Konto an (E-Mail und Passwort, nicht über Apple oder Google). Das Passwort wird verschlüsselt auf deinem Server gespeichert
        und nur an Bring! gesendet.
      </p>
      <label className="field"><span className="lbl">E-Mail bei Bring!</span><input type="email" name="email" required autoComplete="off" /></label>
      <label className="field"><span className="lbl">Passwort</span><input type="password" name="password" required autoComplete="off" /></label>
    </ActionForm>
  );
}

export function BringLinkForm({ bringLists, myLists }: { bringLists: { uuid: string; name: string }[]; myLists: { id: number; title: string }[] }) {
  return (
    <ActionForm action={linkBringList} submitLabel="Verknüpfen und abgleichen">
      <label className="field">
        <span className="lbl">Bring!-Liste</span>
        <select name="bringList" required defaultValue="">
          <option value="" disabled>Bitte wählen</option>
          {bringLists.map((l) => <option key={l.uuid} value={l.uuid}>{l.name}</option>)}
        </select>
      </label>
      <label className="field">
        <span className="lbl">Heimathafen-Liste</span>
        <select name="target" defaultValue="new">
          <option value="new">Neue Liste anlegen (Name wie in Bring!)</option>
          {myLists.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
        </select>
        <small className="hint">Bei einer bestehenden Liste werden ihre offenen Einträge an Bring! gesendet und die Einträge aus Bring! übernommen.</small>
      </label>
    </ActionForm>
  );
}
