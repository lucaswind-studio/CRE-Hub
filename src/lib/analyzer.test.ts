import { test } from "node:test";
import assert from "node:assert/strict";
import {
  annualDebtService,
  analyzeInvestment,
  analyzeLease,
  analyzeCommission,
  leaseSchedule,
  DEFAULT_THRESHOLDS,
  DEFAULT_INVESTMENT,
  DEFAULT_LEASE,
  DEFAULT_COMMISSION,
} from "./analyzer";

const close = (a: number, b: number, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} ≉ ${b}`);

test("mortgage payment matches standard amortization", () => {
  // $1,000,000 at 6.5% over 25 years = $6,752.07/month
  close(annualDebtService(1_000_000, 6.5, 25) / 12, 6752.07);
  close(annualDebtService(1_000_000, 6, 0), 60_000); // interest-only
});

const inv = {
  ...DEFAULT_INVESTMENT,
  price: 2_000_000,
  squareFeet: 20_000,
  grossRent: 200_000,
  reimbursements: 60_000,
  vacancyPct: 5,
  opex: 70_000,
  reservesPsf: 0.15,
  ltvPct: 65,
  interestRatePct: 6.5,
  amortYears: 25,
  closingCostsPct: 2,
};

test("NOI, cap rate, DSCR, cash-on-cash", () => {
  const a = analyzeInvestment(inv, { ...DEFAULT_THRESHOLDS, marketCapRate: 7 });
  close(a.noi, 177_000);
  close(a.capRate, 8.85);
  close(a.pricePsf, 100);
  close(a.dscr, 177_000 / annualDebtService(1_300_000, 6.5, 25), 1e-9);
  close(a.equity, 740_000);
  close(a.cashOnCash, ((177_000 - 3_000 - a.debtService) / 740_000) * 100, 1e-9);
  assert.equal(a.flags.capRate, "good");
});

test("breakpoint prices land exactly on the thresholds", () => {
  const a = analyzeInvestment(inv, DEFAULT_THRESHOLDS);
  close(analyzeInvestment({ ...inv, price: a.maxPriceForDscr }, DEFAULT_THRESHOLDS).dscr, 1.25, 1e-9);
  close(analyzeInvestment({ ...inv, price: a.maxPriceForCoc }, DEFAULT_THRESHOLDS).cashOnCash, 8, 1e-9);
});

test("DSCR below 1.25 is flagged bad", () => {
  const a = analyzeInvestment({ ...inv, price: 2_800_000, ltvPct: 75, interestRatePct: 7.25 }, DEFAULT_THRESHOLDS);
  assert.equal(a.flags.dscr, "bad");
});

test("lease schedule, free rent and net effective rent", () => {
  const l = { ...DEFAULT_LEASE, squareFeet: 5000, baseRatePsf: 12, termMonths: 60, escalationPct: 3, freeRentMonths: 3, tiPsf: 5 };
  const s = leaseSchedule(l);
  assert.equal(s.length, 5);
  close(s[1].ratePsf, 12.36);
  close(s[0].freeRent, 15_000);
  const res = analyzeLease({ ...l, includeCommissionInNer: false }, 0, DEFAULT_THRESHOLDS);
  // (scheduled − free − TI) / SF / years
  close(res.nerPsf, (res.scheduledRent - 15_000 - 25_000) / 5000 / 5);
});

test("commission with co-broke and house split, and tiered lease commission", () => {
  const c = analyzeCommission({ ...DEFAULT_COMMISSION, pct: 3, coBrokePct: 50, yourSplitPct: 60 }, { price: 2_800_000 });
  close(c.gross, 84_000);
  close(c.yourNet, 25_200);
  const sched = leaseSchedule({ ...DEFAULT_LEASE, squareFeet: 1000, baseRatePsf: 10, termMonths: 84, escalationPct: 0 });
  const t = analyzeCommission({ ...DEFAULT_COMMISSION, basis: "lease_gross", pct: 6, tier2Pct: 3, tier2AfterYears: 5, coBrokePct: 0, yourSplitPct: 100 }, { schedule: sched });
  close(t.gross, 5 * 10_000 * 0.06 + 2 * 10_000 * 0.03);
});
