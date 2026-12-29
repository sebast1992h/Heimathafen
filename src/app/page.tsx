import { redirect } from "next/navigation";
import { getContext } from "@/lib/auth";
import { getBoardSettings } from "@/lib/board";

export const dynamic = "force-dynamic";

export default async function Home() {
  const ctx = await getContext();
  redirect(ctx?.isDisplay && getBoardSettings().on ? "/tafel" : "/kalender");
}
