import { ICONS } from "@/lib/symbol-icons";

/** Zeigt ein Symbol: Emoji oder eigene Zeichnung. */
export function Sym({ s }: { s: string }) {
  const icon = s.startsWith("icon:") ? ICONS[s.slice(5)] : null;
  // eslint-disable-next-line @next/next/no-img-element
  return <span className="sym" aria-hidden>{icon ? <img src={`data:image/svg+xml,${encodeURIComponent(icon.svg)}`} alt="" draggable={false} /> : s}</span>;
}
