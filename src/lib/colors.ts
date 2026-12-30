import type { CSSProperties } from "react";

// Farbpalette der Personen. Pro Person: Fläche (tint), kräftig (strong), Text (ink).
export const PALETTE = {
  teal: { label: "Türkis", tint: "#bfe6e3", strong: "#3fb6ac", ink: "#1f5f5a" },
  rose: { label: "Lachs", tint: "#f7cfcf", strong: "#e98a8a", ink: "#7a2f2f" },
  lavender: { label: "Lavendel", tint: "#cfcef5", strong: "#8f8ce6", ink: "#3d3a8f" },
  peach: { label: "Pfirsich", tint: "#fbe3c2", strong: "#f2b15f", ink: "#7a4a0c" },
  mint: { label: "Mintgrün", tint: "#cdeedb", strong: "#4cc58b", ink: "#1e6b45" },
  sky: { label: "Hellblau", tint: "#cfe3f8", strong: "#5a9be6", ink: "#1f4b80" },
  pink: { label: "Pink", tint: "#f9cfe0", strong: "#ec7fae", ink: "#7d2a54" },
  grey: { label: "Grau", tint: "#e4e6ec", strong: "#a9aebb", ink: "#454a5a" },
} as const;

export type ColorKey = keyof typeof PALETTE;
export const COLOR_KEYS = Object.keys(PALETTE) as ColorKey[];
export const isColorKey = (k: string): k is ColorKey => k in PALETTE;

export function colorVars(key?: string | null): CSSProperties {
  const c = PALETTE[(key as ColorKey) in PALETTE ? (key as ColorKey) : "grey"];
  return { "--tint": c.tint, "--strong": c.strong, "--ink": c.ink } as CSSProperties;
}

/** Hervorhebung aus einer Terminregel (Klasse „marked“). */
export const markVars = (key?: string | null): CSSProperties =>
  key && isColorKey(key) ? ({ "--mark": PALETTE[key].strong, "--marktint": PALETTE[key].tint, "--markink": PALETTE[key].ink } as CSSProperties) : {};
