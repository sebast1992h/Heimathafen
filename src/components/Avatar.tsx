import { colorVars } from "@/lib/colors";
import { Balloon } from "@/components/Balloon";

export function Avatar({
  p,
  size = "md",
}: {
  p: { name: string; colorKey: string; emoji?: string | null; photoName?: string | null };
  size?: "sm" | "md" | "lg";
}) {
  return (
    <Balloon name={p.name} size={size}>
    <span className={`avatar ${size}`} style={colorVars(p.colorKey)} aria-hidden>
      {p.photoName ? <img src={`/api/img/${p.photoName}`} alt="" /> : p.emoji || p.name.slice(0, 1).toUpperCase()}
    </span>
    </Balloon>
  );
}
