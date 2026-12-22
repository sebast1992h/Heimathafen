import { KINDS, speciesOf } from "./pet-core";
import type { QuickItem } from "@/components/PetParts";
import type { Pet } from "@/db/schema";
import { lastLogsOn } from "./pets";

const hhmm = (ms: number, tz: string) => new Intl.DateTimeFormat("de-DE", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(ms));

/** Schnelleinträge eines Tieres mit dem heutigen Stand ("07:40 · Anna"). */
export function quickItems(pet: Pet, day: string, tz: string, people: { id: number; name: string }[]): QuickItem[] {
  const last = lastLogsOn(pet.id, day);
  return speciesOf(pet.species).kinds.map((k) => {
    const l = last[k];
    const who = people.find((p) => p.id === l?.userId)?.name;
    return { kind: k, label: KINDS[k].label, emoji: KINDS[k].emoji, last: l ? `${hhmm(l.at, tz)}${who ? ` · ${who}` : ""}` : null, logId: l?.id ?? null };
  });
}
