import "server-only";
import { asc, eq, inArray, sql } from "drizzle-orm";
import { db, trainingAttempts, trainingCards, trainingProgress } from "@/db";
import { todayISO } from "./format";
import { SCENARIOS, STARTER_CARDS, type Scenario } from "./training-content";
import {
  applyAnswer, cardMode, newProgress, orderForReview, pickChoices, type CardMode, type ModuleKey,
} from "./training";
import { DRILL_IDS, drillModule, isDrillId, makeDrill, type Drill, type DrillId } from "./training-drills";

export const cardKey = (id: number) => `card:${id}`;
export const drillKey = (id: DrillId) => `drill:${id}`;
export const scenarioKey = (id: string) => `scenario:${id}`;

/** Adds any missing starter cards. Never touches existing rows, so edits and archived cards stay as they are. */
export async function ensureStarterCards() {
  const slugs = STARTER_CARDS.map((c) => c.slug);
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(trainingCards)
    .where(inArray(trainingCards.slug, slugs));
  if (n < slugs.length) await db.insert(trainingCards).values(STARTER_CARDS).onConflictDoNothing({ target: trainingCards.slug });
}

/** Every card (archived and undefined ones too) with its progress, or null if it's new. */
export async function loadCards() {
  await ensureStarterCards();
  const rows = await db
    .select({ card: trainingCards, progress: trainingProgress })
    .from(trainingCards)
    .leftJoin(trainingProgress, eq(trainingProgress.itemKey, sql`'card:' || ${trainingCards.id}`))
    .orderBy(asc(trainingCards.id));
  return rows.map((r) => ({ ...r.card, progress: r.progress }));
}

export type LoadedCard = Awaited<ReturnType<typeof loadCards>>[number];

/** Cards that can be quizzed: not archived and with a definition. */
export function isUsable(c: LoadedCard): boolean {
  return !c.archivedAt && !!c.definition;
}

export type CardItem = {
  kind: "card";
  itemKey: string;
  mode: CardMode;
  term: string;
  definition: string;
  applyQuestion: string | null;
  applyAnswer: string | null;
  choices: string[]; // only for mode "choice"
};

export async function buildCardPractice(module: ModuleKey): Promise<CardItem[]> {
  const usable = (await loadCards()).filter((c) => isUsable(c) && c.module === module);
  const terms = usable.map((c) => c.term);
  return orderForReview(usable, todayISO()).map((c) => {
    const mode = cardMode(c.progress?.box ?? 1, c, new Set(terms).size);
    return {
      kind: "card",
      itemKey: cardKey(c.id),
      mode,
      term: c.term,
      definition: c.definition!,
      applyQuestion: c.applyQuestion,
      applyAnswer: c.applyAnswer,
      choices: mode === "choice" ? pickChoices(c.term, terms, Math.random) : [],
    };
  });
}

// ---------- Drills ----------

export type DrillItem = { kind: "drill"; itemKey: string; drill: Drill };

/** Adds progress (null if new) to things that live in code rather than the database. */
async function withProgress<T extends { itemKey: string }>(items: T[]) {
  const rows = await db.select().from(trainingProgress).where(inArray(trainingProgress.itemKey, items.map((i) => i.itemKey)));
  const byKey = new Map(rows.map((r) => [r.itemKey, r]));
  return items.map((i) => ({ ...i, progress: byKey.get(i.itemKey) ?? null }));
}

/** Every drill type. The schedule belongs to the type, not the numbers. */
export function loadDrills() {
  return withProgress(DRILL_IDS.map((id) => ({ id, itemKey: drillKey(id), module: drillModule(id) })));
}

/** New numbers each time, picked here so the page can't disagree with the server. */
function drillItem(id: DrillId): DrillItem {
  return { kind: "drill", itemKey: drillKey(id), drill: makeDrill(id, Math.floor(Math.random() * 2 ** 31)) };
}

/** Modules with only a few drill types go round again, with new numbers, until there are this many. */
const MIN_MATH_ITEMS = 6;

export async function buildMathPractice(module: ModuleKey): Promise<DrillItem[]> {
  const drills = orderForReview((await loadDrills()).filter((d) => d.module === module), todayISO());
  return Array.from({ length: Math.max(drills.length, MIN_MATH_ITEMS) }, (_, i) => drillItem(drills[i % drills.length].id));
}

// ---------- Scenarios ----------

export type ScenarioItem = { kind: "scenario"; itemKey: string; scenario: Scenario };
export type PracticeItem = CardItem | DrillItem | ScenarioItem;

export function loadScenarios() {
  return withProgress(SCENARIOS.map((s) => ({ itemKey: scenarioKey(s.id), module: s.module, scenario: s })));
}

export async function buildScenarioPractice(module: ModuleKey): Promise<ScenarioItem[]> {
  const mine = (await loadScenarios()).filter((s) => s.module === module);
  return orderForReview(mine, todayISO()).map(({ itemKey, scenario }) => ({ kind: "scenario", itemKey, scenario }));
}

// ---------- Saving answers ----------

/** Module for an item, looked up on the server so the browser can't record against something that isn't there. */
async function moduleForItem(itemKey: string): Promise<string | null> {
  const drill = itemKey.match(/^drill:(.+)$/)?.[1];
  if (drill) return isDrillId(drill) ? drillModule(drill) : null;
  const scenario = itemKey.match(/^scenario:(.+)$/)?.[1];
  if (scenario) return SCENARIOS.find((s) => s.id === scenario)?.module ?? null;
  const id = Number(itemKey.match(/^card:(\d{1,9})$/)?.[1]);
  if (!id) return null;
  const [card] = await db.select({ module: trainingCards.module }).from(trainingCards).where(eq(trainingCards.id, id));
  return card?.module ?? null;
}

/** Saves the attempt and moves the box together. Saving the same clientId again changes nothing. */
export async function saveAnswer(a: { clientId: string; itemKey: string; mode: "daily" | "practice"; correct: boolean }): Promise<boolean> {
  const itemModule = await moduleForItem(a.itemKey);
  if (!itemModule) return false;
  const today = todayISO();
  await db.transaction(async (tx) => {
    const inserted = await tx
      .insert(trainingAttempts)
      .values({ ...a, module: itemModule, date: today })
      .onConflictDoNothing({ target: trainingAttempts.clientId })
      .returning({ id: trainingAttempts.id });
    if (!inserted.length) return; // a retry of an answer that did get through
    await tx
      .insert(trainingProgress)
      .values({ itemKey: a.itemKey, ...newProgress(today) })
      .onConflictDoNothing({ target: trainingProgress.itemKey });
    const [before] = await tx.select().from(trainingProgress).where(eq(trainingProgress.itemKey, a.itemKey)).for("update");
    const { box, dueDate, timesSeen, timesRight } = applyAnswer(before, a.correct, today);
    await tx
      .update(trainingProgress)
      .set({ box, dueDate, timesSeen, timesRight, lastSeenDate: today, updatedAt: new Date() })
      .where(eq(trainingProgress.id, before.id));
  });
  return true;
}
