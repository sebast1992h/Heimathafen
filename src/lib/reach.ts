import fs from "node:fs";
import { UserError } from "./errors";

// Ein hängendes Netzlaufwerk lässt jeden synchronen Dateizugriff stehen, und damit die ganze App.
// Deshalb wird vorher ohne zu blockieren nachgefragt; je Ordner läuft höchstens eine Nachfrage.
const g = globalThis as unknown as { __hhReach?: Map<string, Promise<unknown>> };
const pending = (g.__hhReach ??= new Map());

export function within<T>(key: string, ms: number, what: () => Promise<T>): Promise<T> {
  let p = pending.get(key) as Promise<T> | undefined;
  if (!p) {
    p = what().finally(() => pending.delete(key));
    pending.set(key, p);
  }
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([
    p,
    new Promise<never>((_, no) => { timer = setTimeout(() => no(new UserError("Das Netzlaufwerk antwortet nicht. Bitte prüfen, ob es erreichbar und eingebunden ist.")), ms); }),
  ]).finally(() => clearTimeout(timer));
}

/** false, wenn der Ordner nicht rechtzeitig antwortet. Ein fehlender Ordner zählt als Antwort. */
export const dirResponds = (dir: string, ms = 4000) =>
  within(`stat:${dir}`, ms, () => fs.promises.stat(dir).then(() => true, () => true)).catch(() => false);
