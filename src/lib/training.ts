// Pure training logic: review schedule, card difficulty, duplicate check. No React, no DB.
import { addDaysISO } from "./format";

export const MODULES = [
  { key: "leasing", name: "Small-bay leasing", covers: "Rent, NNN, concessions, LOIs" },
  { key: "sales", name: "Sale math and lending", covers: "NOI, cap rate, DSCR, returns" },
  { key: "owners", name: "Owner conversations", covers: "Pricing, representation, objections" },
  { key: "buildings", name: "Buildings and deal paperwork", covers: "Industrial specs, market terms, contracts" },
] as const;

export type ModuleKey = (typeof MODULES)[number]["key"];
export const MODULE_KEYS = MODULES.map((m) => m.key) as [ModuleKey, ...ModuleKey[]];

export function isModuleKey(v: unknown): v is ModuleKey {
  return MODULE_KEYS.includes(v as ModuleKey);
}

export function moduleName(key: string): string {
  return MODULES.find((m) => m.key === key)?.name ?? key;
}

// ---------- Review schedule ----------

/** Days until the next review for boxes 1 to 5. */
export const BOX_DAYS = [1, 3, 7, 14, 30] as const;
export const TOP_BOX = BOX_DAYS.length;
/** A card counts as learned from this box up. */
export const LEARNED_BOX = 3;

export type Progress = {
  box: number;
  dueDate: string; // YYYY-MM-DD
  timesSeen: number;
  timesRight: number;
};

/** Where an item starts: box 1, and due right away so the first right answer counts. */
export function newProgress(today: string): Progress {
  return { box: 1, dueDate: today, timesSeen: 0, timesRight: 0 };
}

export function isDue(p: Pick<Progress, "dueDate">, today: string): boolean {
  return p.dueDate <= today;
}

/**
 * Right moves up one box, wrong goes back to box 1.
 * Right before the due date is counted but doesn't move the box or the date.
 */
export function applyAnswer(p: Progress, correct: boolean, today: string): Progress {
  const seen = { timesSeen: p.timesSeen + 1, timesRight: p.timesRight + (correct ? 1 : 0) };
  if (correct && !isDue(p, today)) return { ...p, ...seen };
  const box = correct ? Math.min(TOP_BOX, p.box + 1) : 1;
  return { ...seen, box, dueDate: addDaysISO(today, BOX_DAYS[box - 1]) };
}

/** Due first (oldest first), then new, then whatever is due soonest. Keeps the given order on ties. */
export function orderForReview<T extends { progress: Pick<Progress, "dueDate"> | null }>(items: T[], today: string): T[] {
  const rank = (i: T) => (i.progress == null ? 1 : isDue(i.progress, today) ? 0 : 2);
  return [...items].sort(
    (a, b) => rank(a) - rank(b) || (a.progress?.dueDate ?? "").localeCompare(b.progress?.dueDate ?? ""),
  );
}

// ---------- Daily session ----------

/** Tune the daily session here. */
export const SESSION = {
  cards: 12,
  drills: 3,
  scenarios: 1,
  maxNewCards: 5, // a day, unless there aren't enough other cards
  streakAnswers: 10, // scored answers that make a day count
};

export type SessionCandidate = { itemKey: string; module: ModuleKey; progress: Pick<Progress, "dueDate"> | null };

/** New items one module at a time, starting with the module that has been introduced least. */
function rotateModules<T extends SessionCandidate>(fresh: T[], all: T[]): T[] {
  const left = MODULE_KEYS.map((key) => ({
    seen: all.filter((i) => i.module === key && i.progress).length,
    items: fresh.filter((i) => i.module === key),
  }));
  const out: T[] = [];
  while (out.length < fresh.length) {
    const next = left.filter((m) => m.items.length).reduce((a, b) => (b.seen < a.seen ? b : a));
    out.push(next.items.shift()!);
    next.seen++;
  }
  return out;
}

/**
 * What's left of today's group of cards, drills or scenarios.
 * Due first (oldest first), then new, then due soonest. Everything is worked out from what has been
 * answered so far, so reopening the app gives the same remaining items in the same order.
 */
export function pickForSession<T extends SessionCandidate>(
  all: T[],
  o: { size: number; maxNew?: number; today: string; done: ReadonlySet<string>; newDone?: number },
): T[] {
  const open = all.filter((i) => !o.done.has(i.itemKey));
  const room = Math.max(0, o.size - o.done.size);
  const seen = orderForReview(open.filter((i) => i.progress), o.today);
  const due = seen.filter((i) => isDue(i.progress!, o.today));
  const later = seen.slice(due.length);
  const fresh = rotateModules(open.filter((i) => !i.progress), all);
  const newRoom = Math.min(Math.max(0, (o.maxNew ?? o.size) - (o.newDone ?? 0)), Math.max(0, room - due.length));
  return [...due, ...fresh.slice(0, newRoom), ...later, ...fresh.slice(newRoom)].slice(0, room);
}

/** Days in a row that count, through today, or through yesterday if today isn't done yet. */
export function streakLength(goodDays: Iterable<string>, today: string): number {
  const days = new Set(goodDays);
  let day = days.has(today) ? today : addDaysISO(today, -1);
  let n = 0;
  while (days.has(day)) {
    n++;
    day = addDaysISO(day, -1);
  }
  return n;
}

/** Items missed at least once: lowest share right first, then the most misses. */
export function weakest<T extends { progress: Pick<Progress, "timesSeen" | "timesRight"> | null }>(items: T[], count: number): T[] {
  const share = (i: T) => i.progress!.timesRight / i.progress!.timesSeen;
  const misses = (i: T) => i.progress!.timesSeen - i.progress!.timesRight;
  return items
    .filter((i) => i.progress && misses(i) > 0)
    .sort((a, b) => share(a) - share(b) || misses(b) - misses(a))
    .slice(0, count);
}

// ---------- Cards ----------

export type CardText = {
  term: string;
  definition: string | null;
  applyQuestion: string | null;
  applyAnswer: string | null;
};

export type CardMode = "choice" | "flip" | "apply";

export const CHOICES = 4;

/** Box 1: multiple choice. Box 2: flip. Box 3 and up: the "use it" question, if the card has one. */
export function cardMode(box: number, card: CardText, usableTermsInModule: number): CardMode {
  if (box <= 1) return usableTermsInModule >= CHOICES ? "choice" : "flip";
  if (box === 2) return "flip";
  return card.applyQuestion && card.applyAnswer ? "apply" : "flip";
}

export function shuffle<T>(list: readonly T[], random: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** The right term plus three others from the same module, shuffled. */
export function pickChoices(term: string, moduleTerms: string[], random: () => number): string[] {
  const others = [...new Set(moduleTerms)].filter((t) => t !== term);
  return shuffle([term, ...shuffle(others, random).slice(0, CHOICES - 1)], random);
}

// ---------- Duplicate terms ----------

const normalize = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

/** Every way a term might be typed: "Net operating income (NOI)" is also "net operating income" and "noi". */
function namesFor(term: string): string[] {
  const full = normalize(term);
  const m = full.match(/^(.*?)\s*\(([^)]+)\)\s*(.*)$/);
  return m ? [full, normalize(`${m[1]} ${m[3]}`), normalize(m[2])] : [full];
}

export function findDuplicate<T extends { term: string }>(term: string, existing: T[]): T | undefined {
  const typed = normalize(term);
  if (!typed) return undefined;
  return (
    existing.find((c) => normalize(c.term) === typed) ??
    existing.find((c) => namesFor(c.term).includes(typed) || namesFor(term).includes(normalize(c.term)))
  );
}

// ---------- Navigation ----------

/**
 * Only allow a path inside this app. Browsers read "//host" and "/\host" as another site, and they drop
 * tabs and newlines first, so those are refused too and the rest is checked the way a browser would read it.
 */
export function safeReturnTo(v: unknown, fallback: string): string {
  if (typeof v !== "string" || !v.startsWith("/") || /[\u0000-\u001f\\]/.test(v)) return fallback;
  const here = "http://app.invalid";
  if (!URL.canParse(v, here)) return fallback;
  const url = new URL(v, here);
  if (url.origin !== here || url.pathname.startsWith("//")) return fallback;
  return url.pathname + url.search + url.hash;
}
