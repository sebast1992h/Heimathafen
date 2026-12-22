"use client";
import { createContext, useContext, type ReactNode } from "react";

export type WriteTargetView = { value: string; label: string };
type Value = { targets: WriteTargetView[]; defaultTarget: string };

const Ctx = createContext<Value>({ targets: [{ value: "local", label: "Nur in Heimathafen" }], defaultTarget: "local" });
export const useWriteTargets = () => useContext(Ctx);

export function TargetsProvider({ targets, defaultTarget, children }: Value & { children: ReactNode }) {
  return <Ctx.Provider value={{ targets, defaultTarget }}>{children}</Ctx.Provider>;
}
