// „So geht’s weiter“ nach der Einrichtung: verschwindet, sobald alles da ist oder jemand es schließt.
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { chores, sessions } from "@/db/schema";
import { getSetting } from "./settings";

export type Step = { done: boolean; title: string; text: string; href?: string };

export function startSteps(familyId: number, people: number): Step[] | null {
  if (getSetting("start_hidden") === "1") return null;
  const db = getDb();
  const steps: Step[] = [
    { done: people > 1, title: "Familie anlegen", text: "Ein Profil für jede Person.", href: "/verwaltung?tab=profile" },
    { done: !!db.select({ id: chores.id }).from(chores).where(and(eq(chores.familyId, familyId), eq(chores.active, true))).get(), title: "Erste Aufgabe", text: "Wer macht was, und wann?", href: "/verwaltung?tab=aufgaben" },
    { done: !!db.select({ id: sessions.id }).from(sessions).where(eq(sessions.isDisplay, true)).get(), title: "Wanddisplay einrichten", text: "Am Display anmelden und „Dieses Gerät ist das Wanddisplay“ ankreuzen." },
  ];
  return steps.every((s) => s.done) ? null : steps;
}
