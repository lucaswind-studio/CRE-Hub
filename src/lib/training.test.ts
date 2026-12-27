import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applyAnswer, cardMode, findDuplicate, isDue, MODULE_KEYS, newProgress, orderForReview, pickChoices, pickForSession,
  SESSION, streakLength, weakest, type ModuleKey, type Progress,
} from "./training";
import { safeReturnTo } from "./return-to";
import { SCENARIOS, STARTER_CARDS } from "./training-content";
import { addDaysISO } from "./format";

const TODAY = "2026-12-28";
const at = (box: number, dueDate: string) => ({ box, dueDate, timesSeen: 4, timesRight: 3 });
const card = { term: "T", definition: "D", applyQuestion: "Q", applyAnswer: "A" };

test("a new item starts in box 1: right moves it to box 2, wrong keeps it in box 1", () => {
  assert.deepEqual(applyAnswer(newProgress(TODAY), true, TODAY), { box: 2, dueDate: "2026-12-31", timesSeen: 1, timesRight: 1 });
  assert.deepEqual(applyAnswer(newProgress(TODAY), false, TODAY), { box: 1, dueDate: "2026-12-29", timesSeen: 1, timesRight: 0 });
});

test("right answers climb 3, 7, 14, 30 days and stay in box 5", () => {
  const due = [1, 2, 3, 4, 5].map((box) => applyAnswer(at(box, TODAY), true, TODAY));
  assert.deepEqual(due.map((p) => p.box), [2, 3, 4, 5, 5]);
  assert.deepEqual(due.map((p) => p.dueDate), ["2026-12-31", "2027-01-04", "2027-01-11", "2027-01-27", "2027-01-27"]);
});

test("right before it's due is counted but moves nothing; overdue moves from today", () => {
  assert.deepEqual(applyAnswer(at(3, "2026-12-29"), true, TODAY), { box: 3, dueDate: "2026-12-29", timesSeen: 5, timesRight: 4 });
  assert.equal(applyAnswer(at(3, "2026-11-01"), true, TODAY).dueDate, "2027-01-11");
});

test("wrong always resets to box 1, due tomorrow, even before it's due", () => {
  for (const due of ["2026-11-01", TODAY, "2027-01-20"]) {
    assert.deepEqual(applyAnswer(at(5, due), false, TODAY), { box: 1, dueDate: "2026-12-29", timesSeen: 5, timesRight: 3 });
  }
});

test("due means today or earlier", () => {
  assert.equal(isDue({ dueDate: TODAY }, TODAY), true);
  assert.equal(isDue({ dueDate: "2026-12-29" }, TODAY), false);
});

test("review order: oldest due, then new, then due soonest", () => {
  const items = [
    { id: "later", progress: { dueDate: "2027-01-20" } },
    { id: "new1", progress: null },
    { id: "today", progress: { dueDate: TODAY } },
    { id: "soon", progress: { dueDate: "2026-12-29" } },
    { id: "old", progress: { dueDate: "2026-12-01" } },
    { id: "new2", progress: null },
  ];
  assert.deepEqual(orderForReview(items, TODAY).map((i) => i.id), ["old", "today", "new1", "new2", "soon", "later"]);
});

test("cards get harder by box, with flip as the fallback", () => {
  assert.deepEqual([1, 2, 3, 4, 5].map((b) => cardMode(b, card, 20)), ["choice", "flip", "apply", "apply", "apply"]);
  assert.equal(cardMode(1, card, 3), "flip");
  assert.equal(cardMode(4, { ...card, applyAnswer: null }, 20), "flip");
});

test("choices are four different terms and include the right one", () => {
  const terms = STARTER_CARDS.filter((c) => c.module === "sales").map((c) => c.term);
  for (const term of terms) {
    const picked = pickChoices(term, terms, Math.random);
    assert.equal(new Set(picked).size, 4);
    assert.ok(picked.includes(term));
    assert.ok(picked.every((t) => terms.includes(t)));
  }
});

test("duplicates ignore case and spacing, and match the short form in brackets", () => {
  const list = STARTER_CARDS;
  for (const typed of ["noi", "NOI ", "net  operating INCOME", "Net operating income (NOI)"]) {
    assert.equal(findDuplicate(typed, list)?.slug, "noi", typed);
  }
  assert.equal(findDuplicate("Triple net", list)?.slug, "nnn");
  assert.equal(findDuplicate("Free rent (holiday)", [{ term: "Free rent" }])?.term, "Free rent");
  assert.equal(findDuplicate("Escalation (CPI)", list), undefined);
  assert.equal(findDuplicate("Radius restriction", list), undefined);
  assert.equal(findDuplicate("  ", list), undefined);
});

test("no two starter cards are duplicates of each other", () => {
  for (const c of STARTER_CARDS) assert.equal(findDuplicate(c.term, STARTER_CARDS.filter((o) => o !== c)), undefined, c.slug);
});

test("returnTo only allows paths in this app", () => {
  assert.equal(safeReturnTo("/contacts?q=a", "/x"), "/contacts?q=a");
  for (const bad of ["//evil.com", "/\\evil.com", "/\t/evil.com", "/\n/evil.com", "/\r\\evil.com", "/.//evil.com", "/a/..//evil.com", "//", "https://evil.com", "", null, undefined, ["/a"]]) assert.equal(safeReturnTo(bad, "/x"), "/x");
});

test("80 starter cards, 20 per module, unique slugs, every field filled", () => {
  assert.equal(STARTER_CARDS.length, 80);
  assert.equal(new Set(STARTER_CARDS.map((c) => c.slug)).size, 80);
  for (const m of MODULE_KEYS) assert.equal(STARTER_CARDS.filter((c) => c.module === m).length, 20, m);
  for (const c of STARTER_CARDS) for (const [k, v] of Object.entries(c)) assert.ok(v.trim() && v === v.trim(), `${c.slug}.${k}`);
});

test("16 scenarios with unique ids, every field filled and separate points to tick", () => {
  assert.equal(new Set(SCENARIOS.map((s) => s.id)).size, 16);
  const count = Object.fromEntries(MODULE_KEYS.map((m) => [m, SCENARIOS.filter((s) => s.module === m).length]));
  assert.deepEqual(count, { leasing: 3, sales: 3, owners: 8, buildings: 2 });
  for (const s of SCENARIOS) {
    assert.match(s.id, /^[a-z-]+$/);
    assert.notEqual(s.setup, "");
    for (const v of [s.line, s.strong, s.avoid, ...s.points]) assert.ok(v.trim() && v === v.trim() && !/[*`]/.test(v), `${s.id}: ${v}`);
    assert.ok(s.points.length >= 2 && new Set(s.points).size === s.points.length, s.id);
  }
});

// ---------- Daily session ----------

type Item = { itemKey: string; module: ModuleKey; progress: Progress | null };
const deck = (): Item[] => STARTER_CARDS.map((c, i) => ({ itemKey: `card:${i + 1}`, module: c.module, progress: null }));
const NONE: ReadonlySet<string> = new Set();
const cardsFor = (all: Item[], today: string, done: ReadonlySet<string> = NONE, newDone = 0) =>
  pickForSession(all, { size: SESSION.cards, maxNew: SESSION.maxNewCards, today, done, newDone });

test("the first day is 12 new cards, three from each module, in rotation", () => {
  const picks = cardsFor(deck(), TODAY);
  assert.equal(picks.length, 12);
  assert.deepEqual(picks.slice(0, 5).map((i) => i.module), ["leasing", "sales", "owners", "buildings", "leasing"]);
  for (const m of MODULE_KEYS) assert.equal(picks.filter((i) => i.module === m).length, 3, m);
});

test("due first (oldest first), then at most 5 new, then due soonest", () => {
  const all = deck();
  const due = ["2026-12-01", "2026-12-20", TODAY];
  due.forEach((d, i) => { all[i + 40].progress = at(2, d); });
  for (let i = 0; i < 10; i++) all[i].progress = at(3, addDaysISO(TODAY, 10 - i));
  const picks = cardsFor(all, TODAY);
  assert.deepEqual(picks.slice(0, 3).map((i) => i.progress?.dueDate), due);
  assert.ok(picks.slice(3, 8).every((i) => !i.progress));
  assert.deepEqual(picks.slice(8).map((i) => i.progress?.dueDate), [1, 2, 3, 4].map((n) => addDaysISO(TODAY, n)));
});

test("new cards fill the gap when there aren't enough others, and due cards can fill it all", () => {
  const few = deck();
  few[0].progress = at(2, addDaysISO(TODAY, 2));
  const picks = cardsFor(few, TODAY);
  assert.equal(picks.length, 12);
  assert.equal(picks.filter((i) => !i.progress).length, 11);
  const many = deck().map((i, n) => (n < 30 ? { ...i, progress: at(1, TODAY) } : i));
  assert.ok(cardsFor(many, TODAY).every((i) => i.progress));
});

test("drills and scenarios reach all four modules within days", () => {
  const one = (items: Item[]) => pickForSession(items, { size: 1, today: TODAY, done: NONE })[0];
  const all = deck();
  const modules = MODULE_KEYS.map(() => {
    const pick = one(all);
    pick.progress = at(2, addDaysISO(TODAY, 3));
    return pick.module;
  });
  assert.deepEqual(modules, [...MODULE_KEYS]);
});

test("closing at any point and reopening continues with exactly what was left, over 30 days", () => {
  let all = deck();
  let random = 7;
  const right = () => (random = (random * 1103515245 + 12345) % 2147483648) % 10 < 7;
  for (let d = 0; d < 30; d++) {
    const today = addDaysISO(TODAY, d);
    const plan = cardsFor(all, today).map((i) => i.itemKey);
    assert.equal(plan.length, 12);
    const wasNew = new Set(all.filter((i) => !i.progress).map((i) => i.itemKey));
    const done = new Set<string>();
    for (const key of plan) {
      all = all.map((i) => (i.itemKey === key ? { ...i, progress: applyAnswer(i.progress ?? newProgress(today), right(), today) } : i));
      done.add(key);
      const newDone = [...done].filter((k) => wasNew.has(k)).length;
      assert.deepEqual(cardsFor(all, today, done, newDone).map((i) => i.itemKey), plan.slice(done.size), `day ${d}, after ${done.size}`);
    }
  }
});

test("nothing is left once the group is full, and a small deck just gives what it has", () => {
  const all = deck();
  assert.deepEqual(cardsFor(all, TODAY, new Set(all.slice(0, 12).map((i) => i.itemKey)), 12), []);
  assert.equal(cardsFor(all.slice(0, 3), TODAY).length, 3);
});

test("streak runs through today, or yesterday if today isn't done", () => {
  assert.equal(streakLength([], TODAY), 0);
  assert.equal(streakLength([TODAY], TODAY), 1);
  assert.equal(streakLength(["2026-12-26", "2026-12-27", TODAY], TODAY), 3);
  assert.equal(streakLength(["2026-12-26", "2026-12-27"], TODAY), 2);
  assert.equal(streakLength(["2026-12-25", "2026-12-26"], TODAY), 0);
  assert.equal(streakLength(["2026-12-31", "2027-01-01"], "2027-01-02"), 2);
});

test("weakest items: lowest share right, then most misses, never ones without a miss", () => {
  const p = (id: string, timesRight: number, timesSeen: number) => ({ id, progress: { timesRight, timesSeen } });
  const items = [p("perfect", 5, 5), p("half", 1, 2), p("none1", 0, 1), p("none3", 0, 3), p("most", 4, 5), { id: "new", progress: null }];
  assert.deepEqual(weakest(items, 3).map((i) => i.id), ["none3", "none1", "half"]);
  assert.equal(weakest(items, 9).length, 4);
});
