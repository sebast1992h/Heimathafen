import { ListTabs } from "@/components/ListTabs";
import { requireCtx } from "@/lib/auth";

export default async function PackenPage() {
  const ctx = await requireCtx();
  return <div className="toolbar"><ListTabs on="packen" canEdit={ctx.canEdit} /></div>;
}
