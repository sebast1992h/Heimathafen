"use client";
import { createContext, useContext, type ReactNode } from "react";

/** Tiere für Auswahlfelder in Formularen (Aufgabe und Termin können einem Tier zugeordnet werden). */
export type PetOpt = { id: number; name: string; emoji: string };
const Ctx = createContext<PetOpt[]>([]);
export const usePets = () => useContext(Ctx);
export const PetsProvider = ({ pets, children }: { pets: PetOpt[]; children: ReactNode }) => <Ctx.Provider value={pets}>{children}</Ctx.Provider>;

/** Expeditionen für Auswahlfelder (Aufgabe einer Expedition zuordnen). */
export type ExpOpt = { id: number; title: string; emoji: string };
const ExpCtx = createContext<ExpOpt[]>([]);
export const useExpeditions = () => useContext(ExpCtx);
export const ExpeditionsProvider = ({ expeditions, children }: { expeditions: ExpOpt[]; children: ReactNode }) => <ExpCtx.Provider value={expeditions}>{children}</ExpCtx.Provider>;

/** Kategorien für Aufgaben. */
export type CatOpt = { id: number; name: string; emoji: string };
const CatCtx = createContext<CatOpt[]>([]);
export const useCategories = () => useContext(CatCtx);
export const CategoriesProvider = ({ categories, children }: { categories: CatOpt[]; children: ReactNode }) => <CatCtx.Provider value={categories}>{children}</CatCtx.Provider>;
