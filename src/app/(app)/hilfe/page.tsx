import { HelpCenter } from "@/components/HelpParts";
import { requireCtx } from "@/lib/auth";
import { topicById } from "@/lib/help";

export const metadata = { title: "Hilfe" };

/** Alle Hilfetexte zum Durchsuchen. Liegt in der App, braucht also kein Internet und passt immer zur Version. */
export default async function HilfePage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const ctx = await requireCtx();
  const { t } = await searchParams;
  return <div className="scroll"><HelpCenter key={t} viewer={{ kid: ctx.user.role === "child" && !ctx.isDisplay, canEdit: ctx.canEdit }} initial={topicById(t)?.id} /></div>;
}
