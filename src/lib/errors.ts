// Verständliche Fehlermeldungen für alles, was außerhalb von Heimathafen schiefgehen kann.

/** Ein Fehler, dessen Text schon für Menschen geschrieben ist und so angezeigt werden darf. */
export class UserError extends Error {}

type Raw = { name?: string; message?: string; code?: unknown; stderr?: string; cause?: { code?: string } };

const FILE: Record<string, string> = {
  ENOSPC: "Auf dem Datenträger ist kein Platz mehr frei.",
  EDQUOT: "Auf dem Datenträger ist kein Platz mehr frei.",
  EACCES: "Die Schreib- oder Leserechte für den Ordner fehlen.",
  EPERM: "Die Schreib- oder Leserechte für den Ordner fehlen.",
  EROFS: "Der Ordner ist nur lesbar.",
  ENOENT: "Ein benötigter Ordner oder eine Datei fehlt.",
  EIO: "Der Datenträger oder das Netzlaufwerk antwortet nicht.",
  ESTALE: "Die Verbindung zum Netzlaufwerk ist abgerissen.",
  EHOSTDOWN: "Das Netzlaufwerk ist nicht erreichbar.",
};

/** Macht aus einem beliebigen Fehler einen deutschen Satz, der auch sagt, was man tun kann. */
export function explain(e: unknown, service: string): string {
  if (e instanceof UserError) return e.message;
  const err = (e ?? {}) as Raw;
  const code = typeof err.code === "string" ? err.code : (err.cause?.code ?? "");
  if (err.name === "TimeoutError" || err.name === "AbortError") return `${service} antwortet nicht (Zeitüberschreitung). Bitte später noch einmal versuchen.`;
  if (err.name === "TypeError" && err.message === "fetch failed") {
    if (/CERT|SELF_SIGNED|TLS|SSL/.test(code)) return `${service}: Das Sicherheitszertifikat der Adresse wird nicht anerkannt.`;
    return `${service} ist nicht erreichbar. Bitte Adresse und Internetverbindung des Servers prüfen und später noch einmal versuchen.`;
  }
  if (err.name === "SyntaxError") return `${service} hat unerwartet geantwortet. Bitte später noch einmal versuchen.`;
  if (/No space left/i.test(`${err.stderr ?? ""} ${err.message ?? ""}`)) return FILE.ENOSPC;
  if (FILE[code]) return FILE[code];
  console.error(`[${service}]`, e);
  return `${service}: Das hat nicht geklappt. Bitte später noch einmal versuchen.`;
}
