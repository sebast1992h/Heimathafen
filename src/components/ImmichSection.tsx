import Link from "next/link";
import { ActionButton } from "./ActionForm";
import { ImmichForm } from "./ImmichForm";
import { ModalButton } from "./Modal";
import { disconnectImmich } from "@/app/immich-actions";
import type { Ctx } from "@/lib/auth";
import { immichConfig, immichInfo } from "@/lib/immich";

export function ImmichSection({ ctx }: { ctx: Ctx }) {
  const cfg = immichConfig(), info = immichInfo();
  const admin = ctx.user.role === "admin" && ctx.canEdit;
  return (
    <>
      <h2 className="h3" id="immich">Immich</h2>
      <div className="list">
        <div className="row-item">
          {cfg ? <span>Verbunden mit {cfg.url}{info.version ? ` (Immich ${info.version})` : ""}</span> : <span>Nicht verbunden</span>}
          <small className="hint">{cfg ? <>Welche Fotos am Wanddisplay erscheinen, wählst du unter <Link href="/verwaltung?tab=anzeige">Anzeige → Fotorahmen</Link>.</> : "Fotos aus Immich im Fotorahmen am Wanddisplay zeigen."}</small>
          {cfg && info.broad && <small className="hint">Der Schlüssel darf mehr als nur ansehen. Sicherer ist einer mit den vier Rechten aus der Anleitung.</small>}
          {admin && (
            <span className="rowbtns">
              <ModalButton label={cfg ? "Ändern" : "Mit Immich verbinden"} title="Immich" className={`btn small${cfg ? "" : " primary"}`}>
                <ImmichForm url={cfg?.url} hasKey={!!cfg} />
              </ModalButton>
              {cfg && <ActionButton action={disconnectImmich} className="btn danger small" confirm="Immich trennen? Der Fotorahmen zeigt dann wieder die hochgeladenen Fotos. In Immich ändert sich nichts.">Trennen</ActionButton>}
            </span>
          )}
        </div>
      </div>
    </>
  );
}
