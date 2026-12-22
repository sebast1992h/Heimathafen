import { colorVars } from "@/lib/colors";

export function Avatar({
  p,
  size = "md",
}: {
  p: { name: string; colorKey: string; emoji?: string | null; photoName?: string | null };
  size?: "sm" | "md" | "lg";
}) {
  return (
    <span className={`avatar ${size}`} style={colorVars(p.colorKey)} aria-hidden>
      {p.photoName ? <img src={`/api/img/${p.photoName}`} alt="" /> : p.emoji || p.name.slice(0, 1).toUpperCase()}
    </span>
  );
}
