/** Aus dem Tagesüberblick ein paar gesprochene Sätze für Lautsprecher-Durchsagen. */
export function announcement(o: {
  wochentag: string;
  termine: { titel: string; von: string | null; personen: string[] }[];
  personen: { name: string; schule: { beginn: string | null; tasche: string[] } | null }[];
  essen: { mahlzeit: string; gerichte: string[] }[];
  abreise: string[];
}): string {
  const and = (l: string[]) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} und ${l[l.length - 1]}`);
  const out = [`Guten Morgen! Heute ist ${o.wochentag}.`];
  for (const t of o.abreise) out.push(`Heute geht es los: ${t}.`);
  for (const p of o.personen) {
    if (!p.schule?.beginn) continue;
    out.push(`${p.name} hat ab ${p.schule.beginn} Uhr Schule${p.schule.tasche.length ? ` und braucht ${and(p.schule.tasche)}` : ""}.`);
  }
  if (o.termine.length) out.push(`Termine: ${o.termine.map((t) => `${t.titel}${t.von ? ` um ${t.von} Uhr` : ""}${t.personen.length ? ` für ${and(t.personen)}` : ""}`).join("; ")}.`);
  const dinner = o.essen.find((m) => m.mahlzeit === "abend");
  if (dinner) out.push(`Zum Abendessen gibt es ${and(dinner.gerichte)}.`);
  return out.join(" ");
}
