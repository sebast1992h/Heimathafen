/** "192.168.1.5:9925" -> "http://192.168.1.5:9925" */
export function normalizeUrl(input: string): string | null {
  let s = input.trim().replace(/\/+$/, "");
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = `http://${s}`;
  try {
    const u = new URL(s);
    return u.origin + u.pathname.replace(/\/$/, "");
  } catch {
    return null;
  }
}
