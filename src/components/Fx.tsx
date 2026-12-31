"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { FxState } from "@/lib/effects";

const NONE: FxState = { on: { konfetti: true, schatz: false, geburtstag: false, silvester: false }, tz: "Europe/Berlin", birthdays: [], treasures: [] };
const FxContext = createContext<FxState>(NONE);
export const useFx = () => useContext(FxContext);
export function FxProvider({ value, children }: { value: FxState; children: ReactNode }) {
  return <FxContext.Provider value={value}>{children}</FxContext.Provider>;
}
