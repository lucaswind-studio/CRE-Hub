import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applyAnswer, cardMode, findDuplicate, isDue, MODULE_KEYS, newProgress, orderForReview, pickChoices, safeReturnTo,
} from "./training";
import { SCENARIOS, STARTER_CARDS } from "./training-content";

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
