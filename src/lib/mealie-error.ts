/** Macht aus der Fehlerantwort von Mealie einen kurzen, lesbaren Hinweis (z. B. "Unknown Error: ValidationError"). */
export function describeMealieError(body: string): string {
  const text = body.trim();
  if (!text) return "";
  try {
    const j = JSON.parse(text);
    const d = j?.detail ?? j;
    const parts: string[] = [];
    if (typeof d === "string") parts.push(d);
    else if (d && typeof d === "object") {
      for (const k of ["message", "details", "exception"]) if (typeof d[k] === "string" && d[k]) parts.push(String(d[k]));
      if (Array.isArray(d)) parts.push(d.map((x: any) => x?.msg ?? "").filter(Boolean).join(", "));
    }
    return [...new Set(parts)].join(": ").slice(0, 160);
  } catch {
    return text.startsWith("<") ? "" : text.replace(/\s+/g, " ").slice(0, 120); // HTML-Fehlerseiten nicht anzeigen
  }
}
