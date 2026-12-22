import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { pushSubscriptions } from "@/db/schema";
import { ActionButton } from "@/components/ActionForm";
import { NotifySettings } from "@/components/NotifySettings";
import { logout, setDisplayMode } from "@/app/actions";
import type { Ctx } from "@/lib/auth";

/** Benachrichtigungen dieses Geräts, Wanddisplay-Modus und Abmelden. Wird in der Verwaltung und auf der Seite „Mein Gerät“ gezeigt. */
export function DevicePanel({ ctx }: { ctx: Ctx }) {
  const devices = getDb().select().from(pushSubscriptions).where(eq(pushSubscriptions.userId, ctx.user.id)).all().map((s) => s.device ?? "Gerät");
  return (
    <>
      <h2 className="h3" style={{ paddingTop: "1rem" }}>Benachrichtigungen</h2>
      <div className="list">
        <NotifySettings remEventMin={ctx.user.remEventMin} remApprovals={ctx.user.remApprovals} isParent={ctx.user.role !== "child"} devices={devices} />
      </div>

      <h2 className="h3">Dieses Gerät</h2>
      <div className="list" style={{ paddingBottom: "7rem" }}>
        <div className="row-item">
          <span>Angemeldet als {ctx.user.name}</span>
          <small className="hint">{ctx.isDisplay ? "Wanddisplay-Modus: Bearbeiten ist durch die PIN geschützt." : "Normales Gerät."}</small>
        </div>
        <div style={{ display: "flex", gap: ".6rem", flexWrap: "wrap" }}>
          {ctx.user.role !== "child" && (
            <ActionButton action={setDisplayMode.bind(null, !ctx.isDisplay)} className="btn small">
              {ctx.isDisplay ? "Wanddisplay-Modus beenden" : "Als Wanddisplay verwenden"}
            </ActionButton>
          )}
          <ActionButton action={logout} className="btn danger small">Abmelden</ActionButton>
        </div>
      </div>
    </>
  );
}
