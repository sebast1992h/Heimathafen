"use client";
import { createContext, useContext, type ReactNode } from "react";

/** Tiere für Auswahlfelder in Formularen (Aufgabe und Termin können einem Tier zugeordnet werden). */
export type PetOpt = { id: number; name: string; emoji: string };
const Ctx = createContext<PetOpt[]>([]);
export const usePets = () => useContext(Ctx);
export const PetsProvider = ({ pets, children }: { pets: PetOpt[]; children: ReactNode }) => <Ctx.Provider value={pets}>{children}</Ctx.Provider>;
