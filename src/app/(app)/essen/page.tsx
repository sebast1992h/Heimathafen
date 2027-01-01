import { EmptyState } from "@/components/EmptyState";
import Link from "next/link";
import { More, ViewSelect } from "@/components/Compact";
import { and, desc, eq, gte, lte } from "drizzle-orm";
import { getDb } from "@/db";
import { bringLinks, itemSymbols, lists, mealPlan, recipes } from "@/db/schema";
import { dishSymbol } from "@/lib/symbols";
import { CopyDialog } from "@/components/CopyDialog";
import { DayHead, MealCell, RecipeCard } from "@/components/MealCell";
import { MealDialog } from "@/components/MealDialog";
import { MealSuggest, type SuggestSetup } from "@/components/MealSuggest";
import { canSearch, getAiSettings } from "@/lib/ai";
import { PlanShop } from "@/components/PlanShop";
import { getMealPrefs, getSuggestOptions } from "@/lib/meal-prefs";
import { prefsText } from "@/lib/meal-suggest";
import { ModalButton } from "@/components/Modal";
import { requireCtx } from "@/lib/auth";
import { sortDishes } from "@/lib/courses";
import { addDays, dayNum, dowLabel, fmtDM, isDate, isoWeek, nowIn, weekStart } from "@/lib/dates";
import type { Ingredient, ListOpt, RecipeInfo } from "@/lib/types";

const SLOTS = [
  { key: "breakfast", label: "Frühstück", emoji: "☀️", color: "peach" },
  { key: "lunch", label: "Mittag", emoji: "🍽️", color: "mint" },
  { key: "dinner", label: "Abend", emoji: "🌙", color: "lavender" },
] as const;

const parse = (j: string): Ingredient[] => {
  try { return JSON.parse(j) as Ingredient[]; } catch { return []; }
};

export default async function EssenPage({ searchParams }: { searchParams: Promise<{ v?: string; d?: string }> }) {
  const ctx = await requireCtx();
  const q = await searchParams;
  const today = nowIn(ctx.tz).date;
  const tab = q.v === "rezepte" ? "rezepte" : "plan";
  let anchor = isDate(q.d) ? addDays(q.d, 0) : today;
  if (anchor < "2000-01-01" || anchor > "2100-12-31") anchor = today;
  const start = weekStart(anchor);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));

  const db = getDb();
  const recs = db.select().from(recipes).where(eq(recipes.familyId, ctx.family.id)).orderBy(desc(recipes.id)).all();
  const info = (r: (typeof recs)[number]): RecipeInfo => ({
    id: r.id, title: r.title, emoji: dishSymbol(r.title, r.emoji), imageName: r.imageName, source: r.source, sourceUrl: r.sourceUrl, ingredients: parse(r.ingredientsJson), extras: parse(r.extrasJson), bought: parse(r.boughtJson), rating: r.rating,
  });
  const byId = new Map(recs.map((r) => [r.id, info(r)]));
  const meals = db.select().from(mealPlan).where(and(eq(mealPlan.familyId, ctx.family.id), gte(mealPlan.date, days[0]), lte(mealPlan.date, days[6]))).all();

  // ganz am Anfang, noch nie etwas geplant: eine Zeile, wie es geht
  const fresh = ctx.canEdit && recs.length === 0 && !db.select({ id: mealPlan.id }).from(mealPlan).where(eq(mealPlan.familyId, ctx.family.id)).get();

  const linked = new Set(db.select().from(bringLinks).all().map((l) => l.listId));
  const listOpts: ListOpt[] = db.select().from(lists).where(and(eq(lists.familyId, ctx.family.id), eq(lists.active, true), eq(lists.hidden, false))).orderBy(lists.id).all()
    .map((l) => ({ id: l.id, title: `${l.emoji ?? ""} ${l.title}`.trim(), linked: linked.has(l.id) }));
  // Kacheln: am häufigsten geplant in den letzten 90 Tagen, danach die neuesten
  const times = new Map<number, number>();
  for (const m of db.select({ id: mealPlan.recipeId }).from(mealPlan).where(and(eq(mealPlan.familyId, ctx.family.id), gte(mealPlan.date, addDays(today, -90)))).all()) {
    if (m.id) times.set(m.id, (times.get(m.id) ?? 0) + 1);
  }
  const defaultListId = (listOpts.find((l) => l.linked) ?? listOpts[0])?.id ?? null;
  // Vorschläge nur für Eltern am eigenen Gerät und nur mit eingerichteter KI
  const suggest: SuggestSetup | null = ctx.canEdit && !ctx.isDisplay && getAiSettings().on ? { options: getSuggestOptions(), prefs: prefsText(getMealPrefs()), lists: listOpts, defaultListId, websearch: canSearch() } : null;
  // Die gezeigte Woche ab heute; ist sie vorbei, die nächsten sieben Tage
  const ahead = days.filter((d) => d >= today);
  const suggestDays = ahead.length ? ahead : Array.from({ length: 7 }, (_, i) => addDays(today, i));
  const common = {
    suggest,
    canEdit: ctx.canEdit, isDisplay: ctx.isDisplay, lists: listOpts, defaultListId,
    tiles: [...recs].sort((a, b) => (times.get(b.id) ?? 0) - (times.get(a.id) ?? 0)).slice(0, 8).map(info),
    symbols: Object.fromEntries(db.select().from(itemSymbols).where(eq(itemSymbols.familyId, ctx.family.id)).all().map((s) => [s.name, s.symbol])),
  };

  const slotCounts = (rows: typeof meals) => Object.fromEntries(SLOTS.map((s) => [s.key, rows.filter((m) => m.slot === s.key).length]));

  const href = (v: string, d: string) => `?v=${v}&d=${d}`;
  const range = `${fmtDM(days[0])} – ${fmtDM(days[6])}`;

  return (
    <>
      <div className="toolbar">
        {tab === "plan" && (
          <>
            <Link className="pill round" href={href("plan", addDays(anchor, -7))} aria-label="Vorherige Woche">‹</Link>
            <span className="pill on">{range}</span>
            <Link className="pill round" href={href("plan", addDays(anchor, 7))} aria-label="Nächste Woche">›</Link>
            {!days.includes(today) && <Link className="pill round today-btn" href={href("plan", today)} aria-label="Heute"><span>Heute</span></Link>}
          </>
        )}
        {tab === "rezepte" && ctx.canEdit && (
          <ModalButton label="+ Rezept hinzufügen" title="Rezept hinzufügen" className="btn primary small">
            <MealDialog mode="add" {...common} />
          </ModalButton>
        )}
        <div className="grow" />
        {tab === "plan" && suggest && (
          <ModalButton label="✨ Vorschlagen" title="Essen vorschlagen" className="pill"><MealSuggest days={suggestDays} setup={suggest} /></ModalButton>
        )}
        <ViewSelect label="Bereich" value={tab} options={[["plan", "Plan", href("plan", anchor)], ["rezepte", "Rezepte", href("rezepte", anchor)]]} />
        {tab === "plan" && (
          <More>
            <span className="kw">KW {isoWeek(start)}</span>
            {ctx.canEdit && (
              <ModalButton label="Woche kopieren …" title="Woche kopieren" className="btn small"><CopyDialog mode="week" fromDate={days[0]} counts={slotCounts(meals)} /></ModalButton>
            )}
            {ctx.canEdit && !ctx.isDisplay && listOpts.length > 0 && meals.some((m) => m.date >= today && !m.leftover) && (
              <ModalButton label="Wocheneinkauf …" title="Einkauf für die Woche" className="btn small"><PlanShop source={{ days: ahead }} lists={listOpts} defaultListId={defaultListId} /></ModalButton>
            )}
          </More>
        )}
        <div className="viewswitch swapped" role="tablist" aria-label="Bereich">
          <Link role="tab" aria-selected={tab === "plan"} className={`pill${tab === "plan" ? " on" : ""}`} href={href("plan", anchor)}>Plan</Link>
          <Link role="tab" aria-selected={tab === "rezepte"} className={`pill${tab === "rezepte" ? " on" : ""}`} href={href("rezepte", anchor)}>Rezepte</Link>
        </div>
      </div>

      {tab === "plan" && fresh && <p className="hint pagehint">Tippe auf ein Feld und wähle ein Gericht. Was dafür fehlt, landet auf der Einkaufsliste. <Link className="link" href="/hilfe?t=essen">Mehr dazu</Link></p>}
      {tab === "plan" ? (
        <div className="weekwrap">
          <div className="meals">
            <div />
            {days.map((d) => (
              <DayHead key={d} date={d} label={dowLabel(d)} num={dayNum(d)} today={d === today} canEdit={ctx.canEdit} counts={slotCounts(meals.filter((x) => x.date === d))} />
            ))}
            {SLOTS.map((s) => (
              <div key={s.key} style={{ display: "contents" }}>
                <div className="mlabel"><span>{s.emoji}</span><b>{s.label}</b></div>
                {days.map((d) => (
                  <MealCell
                    key={d + s.key} date={d} slot={s.key} color={s.color} heading={`${dowLabel(d)}, ${fmtDM(d)} · ${s.label}`}
                    dishes={sortDishes(meals.filter((x) => x.date === d && x.slot === s.key)).map((m) => ({
                      id: m.id, title: m.title, emoji: m.leftover ? m.emoji : dishSymbol(m.title, m.emoji), leftover: m.leftover, course: m.course,
                      recipe: m.recipeId ? byId.get(m.recipeId) ?? null : null,
                    }))} {...common}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      ) : recs.length === 0 ? (
        <EmptyState emoji="📖" title="Noch keine Rezepte" help="rezepte"
          text={ctx.canEdit ? "Füge die Adresse einer Rezeptseite ein: Bild und Zutaten holt Heimathafen selbst. Die Zutaten kommen beim Planen mit einem Tipp auf die Einkaufsliste." : "Hier sammelt ihr eure Lieblingsrezepte. Ein Elternteil kann welche hinzufügen."}>
          {ctx.canEdit && <ModalButton label="Erstes Rezept hinzufügen" title="Rezept hinzufügen" className="btn primary small"><MealDialog mode="add" {...common} /></ModalButton>}
        </EmptyState>
      ) : (
        <div className="scroll">
          <div className="recipes">{recs.map((r) => <RecipeCard key={r.id} recipe={info(r)} {...common} />)}</div>
        </div>
      )}
    </>
  );
}
