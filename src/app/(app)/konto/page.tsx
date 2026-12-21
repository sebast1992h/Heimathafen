import { redirect } from "next/navigation";
import { DevicePanel } from "@/components/DevicePanel";
import { requireCtx } from "@/lib/auth";

/** „Mein Gerät“ für alle ohne Verwaltungsrechte (Kinder): Benachrichtigungen einschalten und abmelden. */
export default async function KontoPage() {
  const ctx = await requireCtx();
  if (ctx.canEdit) redirect("/verwaltung?tab=geraet");
  return <div className="scroll">{<DevicePanel ctx={ctx} />}</div>;
}
