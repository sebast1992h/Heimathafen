import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { bringAccounts, bringLinks, lists } from "@/db/schema";
import { ActionButton } from "./ActionForm";
import { BringConnectForm, BringLinkForm } from "./BringForms";
import { ModalButton } from "./Modal";
import { disconnectBring, refreshBringLists, syncBringNow, unlinkBringList } from "@/app/actions";
import type { Ctx } from "@/lib/auth";

export function BringSection({ ctx }: { ctx: Ctx }) {
  const db = getDb();
  const acc = db.select().from(bringAccounts).where(eq(bringAccounts.familyId, ctx.family.id)).get();
  const myLists = db.select().from(lists).where(and(eq(lists.familyId, ctx.family.id), eq(lists.active, true))).all().filter((l) => !l.hidden || ctx.canEdit);
  const links = acc ? db.select().from(bringLinks).where(eq(bringLinks.accountId, acc.id)).all() : [];
  const linked = new Set(links.map((l) => l.listId));
  const stamp = (t: number | null) =>
    t ? new Intl.DateTimeFormat("de-DE", { timeZone: ctx.tz, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(t) : null;
  const bringLists: { uuid: string; name: string }[] = acc ? JSON.parse(acc.listsJson) : [];

  return (
    <>
      <h2 className="h3" id="bring">Bring!</h2>
      <div className="list">
        {!acc && (
          <div className="row-item">
            <span>Nicht verbunden</span>
            <small className="hint">Einkaufslisten mit der Bring!-App abgleichen.</small>
            {ctx.canEdit && (
              <span className="rowbtns">
                <ModalButton label="Mit Bring! verbinden" title="Bring! verbinden" className="btn primary small"><BringConnectForm /></ModalButton>
              </span>
            )}
          </div>
        )}
        {acc && (
          <div className="row-item">
            <span>{acc.name ? `${acc.name} (${acc.email})` : acc.email}</span>
            {acc.status === "error" && <small className="form-error">{acc.lastError}</small>}
            {ctx.canEdit && (
              <span className="rowbtns">
                <ModalButton label="Bring!-Liste verbinden" title="Bring!-Liste verbinden" className="btn small">
                  <BringLinkForm bringLists={bringLists.filter((b) => !links.some((l) => l.bringListUuid === b.uuid))} myLists={myLists.filter((l) => !linked.has(l.id)).map((l) => ({ id: l.id, title: l.title }))} />
                </ModalButton>
                <ActionButton action={refreshBringLists} className="btn small" keepOpen>Listen neu laden</ActionButton>
                <ModalButton label="Konto ändern" title="Bring!-Konto" className="btn small"><BringConnectForm /></ModalButton>
                <ActionButton action={disconnectBring} className="btn danger small" confirm="Bring! wirklich trennen? Die Listen in Heimathafen bleiben erhalten.">Trennen</ActionButton>
              </span>
            )}
          </div>
        )}
        {links.map((l) => {
          const mine = myLists.find((m) => m.id === l.listId);
          return (
            <div className="row-item" key={l.id}>
              <span>{mine?.emoji} {mine?.title ?? "Liste"} ⇄ {l.bringListName}</span>
              <small className="hint">{l.lastSyncedAt ? `Stand ${stamp(l.lastSyncedAt)} Uhr` : "noch nicht abgeglichen"}</small>
              {l.lastError && <small className="form-error">{l.lastError}</small>}
              <span className="rowbtns">
                <ActionButton action={syncBringNow.bind(null, l.id)} className="btn small" keepOpen>Jetzt abgleichen</ActionButton>
                {ctx.canEdit && <ActionButton action={unlinkBringList.bind(null, l.id)} className="btn small" confirm="Verknüpfung lösen? Die Einträge bleiben in beiden Listen bestehen.">Lösen</ActionButton>}
              </span>
            </div>
          );
        })}
        <p className="hint">
          Bring! bietet keine offizielle Schnittstelle für eigene Apps. Heimathafen nutzt dieselbe Schnittstelle wie die Bring!-App, sie kann sich jederzeit ändern.
          Dann erscheint hier ein Fehler, die Listen in Heimathafen funktionieren weiter. Abgeglichen wird jede Minute und sofort nach Änderungen.
          Wenn beide Seiten gleichzeitig etwas ändern, gilt der Stand von Bring!.
        </p>
      </div>
    </>
  );
}
