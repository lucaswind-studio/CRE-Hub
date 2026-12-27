import { test } from "node:test";
import assert from "node:assert/strict";
import { buildDrill, checkDrill, dailySeed, DRILL_IDS, drillModule, makeDrill, type Drill, type DrillId } from "./training-drills";
import { parseNum } from "./format";
import { MODULE_KEYS } from "./training";

const LEASE = { fee: 6, coBroke: 50, split: 60 } as const;

// Every worked example from the spec: drill, expected answer, how close, expected pick.
const EXAMPLES: [Drill, number, number, string?][] = [
  [buildDrill("nnn-monthly", { sf: 3000, base: 13.5, nnn: 4.25 }), 4437.5, 0.005],
  [buildDrill("quote-compare", { sf: 2400, base: 12, nnn: 4.5, gross: 17.25 }), 1800, 0.005, "A"],
  [buildDrill("escalated-rate", { base: 12, bump: 3, year: 4 }), 13.11, 0.005],
  [buildDrill("free-rent-cost", { sf: 5000, base: 12, free: 3 }), 15_000, 0.005],
  [buildDrill("ner", { sf: 5000, base: 12, term: 60, free: 3, ti: 5 }), 10.4, 0.005],
  [buildDrill("lease-commission", { sf: 4000, base: 14, term: 36, ...LEASE }), 3024, 0.005],
  [buildDrill("lease-payback", { sf: 4000, base: 12, free: 2, ti: 6 }), 8, 0],
  [buildDrill("noi", { rent: 120_000, reimb: 36_000, vacancy: 5, opex: 45_000 }), 103_200, 0.005],
  [buildDrill("value-from-cap", { noi: 84_000, cap: 7 }), 1_200_000, 0.005],
  [buildDrill("cap-rate", { price: 1_500_000, noi: 108_750 }), 7.25, 0.005],
  [buildDrill("rent-gap-value", { sf: 10_000, inPlace: 9, market: 11.5, cap: 7 }), 357_142.86, 0.005],
  [buildDrill("dscr", { loan: 1_000_000, rate: 6.5, noi: 100_000 }), 1.23, 0.005, "No"],
  [buildDrill("max-loan", { noi: 100_000, dscr: 1.25, rate: 6.5 }), 987_351, 0.5],
  [buildDrill("cash-on-cash", { price: 1_200_000, noi: 90_000, ltv: 65, rate: 6.5 }), 6.04, 0.005],
  [buildDrill("debt-yield", { loan: 900_000, noi: 85_500 }), 9.5, 0.005],
  [buildDrill("seller-net", { price: 1_400_000, fee: 5, payoff: 600_000 }), 720_200, 0.005],
  [buildDrill("price-psf", { sf: 8000, rate: 145 }), 1_160_000, 0.005],
  [buildDrill("sale-commission", { price: 2_800_000, fee: 3, coBroke: 50, split: 60 }), 25_200, 0.005],
  [buildDrill("site-coverage", { building: 18_000, acres: 1.2 }), 34.4, 0.05],
  [buildDrill("parking-ratio", { spaces: 24, building: 12_000 }), 2, 0.005],
];

test("all 20 worked examples", () => {
  assert.deepEqual(EXAMPLES.map(([d]) => d.id), DRILL_IDS);
  assert.equal(DRILL_IDS.length, 20);
  for (const [d, want, within, pick] of EXAMPLES) {
    assert.ok(Math.abs(d.answer - want) <= within, `${d.id}: ${d.answer} vs ${want}`);
    assert.equal(d.choice?.correct, pick, d.id);
    assert.ok(checkDrill(d, want, pick ?? null), `${d.id}: the listed answer is accepted`);
  }
});

test("the figures shown in the lending examples match the spec", () => {
  const shown = (id: DrillId) => EXAMPLES.find(([d]) => d.id === id)![0].inputs.map((i) => i.value);
  assert.ok(shown("dscr").includes("$81,025"));
  assert.ok(shown("max-loan").includes("8.10%"));
  assert.ok(shown("cash-on-cash").includes("$63,199"));
  assert.ok(shown("cash-on-cash").includes("$444,000"));
});

// Lowest and highest answer the input ranges allow.
const LIMITS: Record<DrillId, [number, number]> = {
  "nnn-monthly": [1300, 16_000],
  "quote-compare": [300, 16_000],
  "escalated-rate": [10.2, 21.88],
  "free-rent-cost": [1250, 60_000],
  ner: [5.5, 17],
  "lease-commission": [450, 37_800],
  "lease-payback": [2, 15],
  noi: [40_000, 310_000],
  "value-from-cap": [555_555, 5_000_000],
  "cap-rate": [5.5, 9],
  "rent-gap-value": [55_555, 1_666_667],
  dscr: [1, 1.6],
  "max-loan": [390_000, 3_400_000],
  "cash-on-cash": [0, 14],
  "debt-yield": [7, 12],
  "seller-net": [320_000, 2_860_000],
  "price-psf": [400_000, 5_000_000],
  "sale-commission": [5600, 126_000],
  "site-coverage": [20, 50],
  "parking-ratio": [1, 4],
};

test("200 random seeds per drill give finite answers in range, and the steps end on the answer", () => {
  for (const id of DRILL_IDS) {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 200; seed++) {
      const d = makeDrill(id, seed * 7919);
      const where = `${id} seed ${seed * 7919}: ${JSON.stringify(d.inputs)}`;
      const [lo, hi] = LIMITS[id];
      assert.ok(Number.isFinite(d.answer) && d.answer >= lo - 1e-6 && d.answer <= hi + 1e-6, `${where} → ${d.answer}`);
      assert.ok(d.tolerance > 0, where);
      assert.ok(checkDrill(d, d.answer, d.choice?.correct ?? null), where);
      const text = JSON.stringify(d);
      assert.ok(!/NaN|Infinity|undefined|—/.test(text), `${where}: ${text}`);
      assert.equal(d.steps.filter((s) => s.strong).length, 1, where);
      seen.add(JSON.stringify(d.inputs));
    }
    assert.ok(seen.size > 100, `${id} only made ${seen.size} different drills`);
  }
});

test("typing the answer exactly as shown is accepted", () => {
  for (const id of DRILL_IDS) {
    for (let seed = 1; seed <= 200; seed++) {
      const d = makeDrill(id, seed);
      const shown = d.steps.find((s) => s.strong)!.value.replace(/\/SF|x$|Month /g, "");
      const typed = parseNum(shown);
      assert.ok(typed != null && checkDrill(d, typed, d.choice?.correct ?? null), `${id}: ${shown} vs ${d.answer}`);
    }
  }
});

test("working only from the figures on screen still lands within tolerance", () => {
  const n = (s: string) => parseNum(s.replace(/x$/, ""))!;
  for (let seed = 1; seed <= 200; seed++) {
    const dscr = makeDrill("dscr", seed);
    assert.ok(checkDrill(dscr, n(dscr.inputs[0].value) / n(dscr.inputs[2].value), dscr.choice!.correct));
    const loan = makeDrill("max-loan", seed);
    assert.ok(checkDrill(loan, n(loan.inputs[0].value) / n(loan.inputs[1].value) / (n(loan.inputs[2].value) / 100), null));
    const coc = makeDrill("cash-on-cash", seed);
    assert.ok(checkDrill(coc, ((n(coc.inputs[1].value) - n(coc.inputs[3].value)) / n(coc.inputs[4].value)) * 100, null));
  }
});

test("dscr is never too close to call, and quotes are never equal", () => {
  for (let seed = 1; seed <= 200; seed++) {
    assert.ok(Math.abs(makeDrill("dscr", seed).answer - 1.25) >= 0.03 - 1e-9);
    assert.ok(makeDrill("quote-compare", seed).answer > 0);
  }
});

test("payback steps add up to the analyzer's month", () => {
  for (let seed = 1; seed <= 200; seed++) {
    const d = makeDrill("lease-payback", seed);
    const needed = Number(d.steps[2].value);
    assert.ok(Math.abs(Number(d.steps[3].value) - needed) <= 1.05, JSON.stringify(d.steps));
  }
});

test("the same seed always gives the same drill", () => {
  for (const id of DRILL_IDS) assert.deepEqual(makeDrill(id, 42), makeDrill(id, 42));
});

test("answers accept $, commas and %, within tolerance, and need the right pick", () => {
  const [nnn, quote, rate] = [EXAMPLES[0][0], EXAMPLES[1][0], EXAMPLES[9][0]];
  assert.equal(checkDrill(nnn, parseNum("$4,437.50")!, null), true);
  assert.equal(checkDrill(nnn, 4437.5 * 1.0099, null), true);
  assert.equal(checkDrill(nnn, 4437.5 * 1.011, null), false);
  assert.equal(checkDrill(nnn, 3375, null), false); // left out the NNN charges
  assert.equal(checkDrill(quote, 1800, "A"), true);
  assert.equal(checkDrill(quote, 1800, "B"), false);
  assert.equal(checkDrill(quote, 1800, null), false);
  assert.equal(checkDrill(rate, parseNum("7.3%")!, null), true);
  assert.equal(checkDrill(rate, 7.31, null), false);
});

test("every module has at least two drills", () => {
  const count = Object.fromEntries(MODULE_KEYS.map((m) => [m, DRILL_IDS.filter((id) => drillModule(id) === m).length]));
  assert.deepEqual(count, { leasing: 7, sales: 8, owners: 3, buildings: 2 });
});

test("escalation: adding instead of compounding is wrong, the rounded right answer is right", () => {
  const spec = buildDrill("escalated-rate", { base: 12, bump: 3, year: 4 });
  assert.equal(checkDrill(spec, 13.08, null), false);
  for (const ok of [13.11, 13.1127, 13.1, 13.15]) assert.equal(checkDrill(spec, ok, null), true, String(ok));
  assert.equal(checkDrill(spec, 13.17, null), false);
  assert.equal(checkDrill(buildDrill("escalated-rate", { base: 12, bump: 3, year: 2 }), 12.36, null), true); // same either way
  for (let seed = 1; seed <= 2000; seed++) {
    const d = makeDrill("escalated-rate", seed);
    assert.ok(checkDrill(d, Number(d.answer.toFixed(2)), null), JSON.stringify(d.inputs));
    if (d.trap != null) assert.ok(!checkDrill(d, Number(d.trap.toFixed(2)), null), JSON.stringify(d.inputs));
  }
});

test("daily numbers stay the same all day and change the next day", () => {
  for (const id of DRILL_IDS) {
    const on = (day: string) => makeDrill(id, dailySeed(day, id));
    assert.deepEqual(on("2026-12-28"), on("2026-12-28"));
    const month = new Set(Array.from({ length: 28 }, (_, i) => JSON.stringify(on(`2027-02-${String(i + 1).padStart(2, "0")}`).inputs)));
    assert.ok(month.size >= 26, `${id}: ${month.size}`);
  }
});
