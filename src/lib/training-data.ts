import "server-only";
import { and, asc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { db, trainingAttempts, trainingCards, trainingProgress } from "@/db";
import { addDaysISO, todayISO } from "./format";
import { SCENARIOS, STARTER_CARDS, type Scenario } from "./training-content";
import {
  applyAnswer, cardMode, isDue, isModuleKey, newProgress, orderForReview, pickChoices, pickForSession, SESSION, streakLength,
  weakest, type CardMode, type ModuleKey,
} from "./training";
import { DRILL_IDS, drillInfo, drillModule, isDrillId, makeDrill, type Drill, type DrillId } from "./training-drills";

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
export async function loadCards({ addMissing = true } = {}) {
  if (addMissing) await ensureStarterCards();
  const rows = await db
    .select({ card: trainingCards, progress: trainingProgress })
    .from(trainingCards)
    .leftJoin(trainingProgress, eq(trainingProgress.itemKey, sql`'card:' || ${trainingCards.id}`))
    .orderBy(asc(trainingCards.id));
  return rows.map((r) => ({
    ...r.card,
    module: isModuleKey(r.card.module) ? r.card.module : ("leasing" as const),
    itemKey: cardKey(r.card.id),
    progress: r.progress,
  }));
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

/** Turns a card into a question. Wrong choices come from the usable cards in the same module. */
function cardItem(c: LoadedCard, usable: LoadedCard[]): CardItem {
  const terms = usable.filter((o) => o.module === c.module).map((o) => o.term);
  const mode = cardMode(c.progress?.box ?? 1, c, new Set(terms).size);
  return {
    kind: "card",
    itemKey: c.itemKey,
    mode,
    term: c.term,
    definition: c.definition ?? "",
    applyQuestion: c.applyQuestion,
    applyAnswer: c.applyAnswer,
    choices: mode === "choice" ? pickChoices(c.term, terms, Math.random) : [],
  };
}

export async function buildCardPractice(module: ModuleKey): Promise<CardItem[]> {
  const usable = (await loadCards()).filter((c) => isUsable(c) && c.module === module);
  return orderForReview(usable, todayISO()).map((c) => cardItem(c, usable));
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

// ---------- Daily session ----------

/** A drill missed earlier today. Its numbers weren't saved, so only the lesson is left. */
export type MissedNote = { kind: "note"; itemKey: string; title: string; detail: string };

async function loadToday(today: string) {
  const answers = await db
    .select({ itemKey: trainingAttempts.itemKey, correct: trainingAttempts.correct })
    .from(trainingAttempts)
    .where(and(eq(trainingAttempts.date, today), eq(trainingAttempts.mode, "daily")))
    .orderBy(asc(trainingAttempts.id));
  const cardKeys = answers.map((a) => a.itemKey).filter((k) => k.startsWith("card:"));
  const before = cardKeys.length
    ? await db
        .selectDistinct({ itemKey: trainingAttempts.itemKey })
        .from(trainingAttempts)
        .where(and(inArray(trainingAttempts.itemKey, cardKeys), lt(trainingAttempts.date, today)))
    : [];
  return { answers, newCards: cardKeys.length - before.length };
}

export async function loadStreak(): Promise<number> {
  const days = await db
    .select({ date: trainingAttempts.date })
    .from(trainingAttempts)
    .groupBy(trainingAttempts.date)
    .having(sql`count(*) >= ${SESSION.streakAnswers}`);
  return streakLength(days.map((d) => d.date), todayISO());
}

/** Everything the Training home, the session and the dashboard need to know about today. */
export async function loadDaily(options?: { addMissing?: boolean }) {
  const today = todayISO();
  const [allCards, drills, scenarios, { answers, newCards }, streak] = await Promise.all([
    loadCards(options), loadDrills(), loadScenarios(), loadToday(today), loadStreak(),
  ]);
  const cards = allCards.filter(isUsable);
  const doneOf = (kind: string) => new Set(answers.map((a) => a.itemKey).filter((k) => k.startsWith(`${kind}:`)));
  const left = {
    cards: pickForSession(cards, { size: SESSION.cards, maxNew: SESSION.maxNewCards, today, done: doneOf("card"), newDone: newCards }),
    drills: pickForSession(drills, { size: SESSION.drills, today, done: doneOf("drill") }),
    scenarios: pickForSession(scenarios, { size: SESSION.scenarios, today, done: doneOf("scenario") }),
  };
  return {
    today, allCards, cards, drills, scenarios, answers, left, streak,
    answered: answers.length,
    right: answers.filter((a) => a.correct).length,
    remaining: left.cards.length + left.drills.length + left.scenarios.length,
    due: [...cards, ...drills, ...scenarios].filter((i) => i.progress && isDue(i.progress, today)).length,
  };
}

export type Daily = Awaited<ReturnType<typeof loadDaily>>;

export async function buildSession() {
  const d = await loadDaily();
  const items: PracticeItem[] = [
    ...d.left.cards.map((c) => cardItem(c, d.cards)),
    ...d.left.drills.map((x) => drillItem(x.id)),
    ...d.left.scenarios.map((s): ScenarioItem => ({ kind: "scenario", itemKey: s.itemKey, scenario: s.scenario })),
  ];
  const missed = d.answers.filter((a) => !a.correct).flatMap(({ itemKey }): (CardItem | ScenarioItem | MissedNote)[] => {
    const card = d.cards.find((c) => c.itemKey === itemKey);
    if (card) return [cardItem(card, d.cards)];
    const scenario = d.scenarios.find((s) => s.itemKey === itemKey);
    if (scenario) return [{ kind: "scenario", itemKey, scenario: scenario.scenario }];
    const drill = d.drills.find((x) => x.itemKey === itemKey);
    if (!drill) return []; // a term deleted since
    const { question, miss } = drillInfo(drill.id);
    return [{ kind: "note", itemKey, title: question, detail: miss }];
  });
  return { today: d.today, items, missed, answered: d.answered, right: d.right, streak: d.streak };
}

// ---------- Progress ----------

/** Share right per module over the last 30 days, today included. Null when nothing was answered. */
export async function loadAccuracy(): Promise<Map<string, number>> {
  const rows = await db
    .select({ module: trainingAttempts.module, share: sql<number>`avg(${trainingAttempts.correct}::int)::float8` })
    .from(trainingAttempts)
    .where(gte(trainingAttempts.date, addDaysISO(todayISO(), -29)))
    .groupBy(trainingAttempts.module);
  return new Map(rows.map((r) => [r.module, r.share]));
}

export function weakestItems({ cards, drills, scenarios }: Daily, count = 5) {
  const practice = (m: string, type: string) => `/training/practice?module=${m}&type=${type}`;
  return weakest(
    [
      ...cards.map((c) => ({ ...c, label: c.term, type: "Card", href: `/training/terms/${c.id}?returnTo=/training` })),
      ...drills.map((d) => ({ ...d, label: drillInfo(d.id).question, type: "Math", href: practice(d.module, "math") })),
      ...scenarios.map((s) => ({ ...s, label: `“${s.scenario.line}”`, type: "Scenario", href: practice(s.module, "scenarios") })),
    ],
    count,
  );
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

/**
 * Saves the attempt and moves the box together. Saving the same clientId again changes nothing,
 * and neither does a second daily answer for the same item on the same day (an old tab, or a second phone).
 */
export async function saveAnswer(a: { clientId: string; itemKey: string; mode: "daily" | "practice"; correct: boolean }): Promise<boolean> {
  const itemModule = await moduleForItem(a.itemKey);
  if (!itemModule) return false;
  const today = todayISO();
  await db.transaction(async (tx) => {
    // Lock the item's progress first, so two saves of the same item can't cross.
    await tx
      .insert(trainingProgress)
      .values({ itemKey: a.itemKey, ...newProgress(today) })
      .onConflictDoNothing({ target: trainingProgress.itemKey });
    const [before] = await tx.select().from(trainingProgress).where(eq(trainingProgress.itemKey, a.itemKey)).for("update");
    if (a.mode === "daily") {
      const [already] = await tx
        .select({ id: trainingAttempts.id })
        .from(trainingAttempts)
        .where(and(eq(trainingAttempts.itemKey, a.itemKey), eq(trainingAttempts.date, today), eq(trainingAttempts.mode, "daily")))
        .limit(1);
      if (already) return;
    }
    const inserted = await tx
      .insert(trainingAttempts)
      .values({ ...a, module: itemModule, date: today })
      .onConflictDoNothing({ target: trainingAttempts.clientId })
      .returning({ id: trainingAttempts.id });
    if (!inserted.length) return; // a retry of an answer that did get through
    const { box, dueDate, timesSeen, timesRight } = applyAnswer(before, a.correct, today);
    await tx
      .update(trainingProgress)
      .set({ box, dueDate, timesSeen, timesRight, lastSeenDate: today, updatedAt: new Date() })
      .where(eq(trainingProgress.id, before.id));
  });
  return true;
}
