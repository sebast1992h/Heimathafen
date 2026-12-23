/** Gänge einer Mahlzeit (reine Logik). */
export const COURSES = ["Vorspeise", "Hauptgericht", "Beilage", "Dessert"] as const;
export const MAIN_COURSE = "Hauptgericht";
export const MAX_DISHES = 20; // je Mahlzeit

/** Eingabe säubern; Bekanntes bekommt die feste Schreibweise, leer = Hauptgericht. */
export function cleanCourse(v: unknown): string {
  const s = String(v ?? "").replace(/\s+/g, " ").trim().slice(0, 30);
  return COURSES.find((c) => c.toLowerCase() === s.toLowerCase()) ?? (s || MAIN_COURSE);
}

/** Essensreihenfolge; eigene Namen kommen vor dem Dessert. */
const rank = (course: string) => ({ Vorspeise: 0, Hauptgericht: 1, Beilage: 2, Dessert: 4 } as Record<string, number>)[course] ?? 3;

export function sortDishes<T extends { id: number; course: string }>(dishes: T[]): T[] {
  return [...dishes].sort((a, b) => rank(a.course) - rank(b.course) || a.id - b.id);
}
