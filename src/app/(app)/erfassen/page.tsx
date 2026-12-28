import Link from "next/link";
import { redirect } from "next/navigation";
import { Capture } from "@/components/Capture";
import { getAiSettings } from "@/lib/ai";
import { PROVIDERS } from "@/lib/ai-core";
import { requireCtx } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function ErfassenPage() {
  const ctx = await requireCtx();
  if (!ctx.canEdit || ctx.isDisplay) redirect("/kalender"); // nur Eltern am eigenen Gerät
  const s = getAiSettings();
  return (
    <div className="scroll">
      <div className="tabbody">
        <h2 className="h3">Aus Foto oder Text erfassen</h2>
        {s.on
          ? <Capture people={ctx.people.map((p) => ({ id: p.id, name: p.name, inSchool: p.inSchool }))} provider={PROVIDERS[s.provider]} />
          : <p className="lead">Das Erfassen mit KI ist noch aus. Du richtest es unter <Link href="/verwaltung?tab=ki">Verwaltung → KI</Link> ein.</p>}
      </div>
    </div>
  );
}
