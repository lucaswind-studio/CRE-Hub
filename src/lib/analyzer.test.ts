import { test } from "node:test";
import assert from "node:assert/strict";
import {
  annualDebtService,
  analyzeInvestment,
  analyzeLease,
  analyzeCommission,
  leaseSchedule,
  bayRent,
  compareFullyLeased,
  convertBayUnit,
  fullyLeasedInputs,
  newBay,
  removeBay,
  summarizeBays,
  type Bay,
  type InvestmentInputs,
  DEFAULT_THRESHOLDS,
  DEFAULT_INVESTMENT,
  DEFAULT_LEASE,
  DEFAULT_COMMISSION,
} from "./analyzer";
import { buildInitial } from "./analyzer-initial";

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

// ---------- Rent roll by bay ----------

const bay = (id: number, over: Partial<Bay>): Bay => ({ ...newBay([]), id, ...over });
const T7 = { ...DEFAULT_THRESHOLDS, marketCapRate: 7 };
const rollInv: InvestmentInputs = {
  ...DEFAULT_INVESTMENT,
  price: 1_000_000,
  squareFeet: 6_000,
  useBays: true,
  bays: [
    bay(1, { sf: 1_500, rent: 14 }),
    bay(2, { sf: 2_000, rent: 13.5 }),
    bay(3, { sf: 2_500, vacant: true, marketRent: 12 }),
  ],
  vacantReimbPsf: 4,
  reimbursements: 16_000,
  otherIncome: 0,
  vacancyPct: 5,
  opex: 30_000,
};

test("bays, today: vacant bays earn nothing", () => {
  const s = summarizeBays(rollInv.bays);
  const a = analyzeInvestment(rollInv, T7);
  close(a.baseRent, 48_000);
  close(s.occupiedPct, 58.3, 0.05);
  close(s.avgOccupiedPsf, 13.71, 0.005);
  close(a.noi, 30_800);
  close(a.capRate, 3.08, 0.005);
  close(a.maxPriceAtMarketCap, 440_000);
});

test("bays, fully leased: vacant bays at market rent plus their reimbursements", () => {
  const i = fullyLeasedInputs(rollInv);
  const a = analyzeInvestment(i, T7);
  close(a.baseRent, 78_000);
  close(i.reimbursements, 26_000);
  close(a.noi, 68_800);
  close(a.capRate, 6.88, 0.005);
  close(a.maxPriceAtMarketCap, 982_857, 0.5);
  const c = compareFullyLeased(rollInv, T7);
  close(c.baseRent.diff, 30_000);
  close(c.noi.diff, 38_000);
});

test("bays, today matches typing the same total rent", () => {
  assert.deepEqual(analyzeInvestment(rollInv, T7), analyzeInvestment({ ...rollInv, useBays: false, grossRent: 48_000 }, T7));
});

test("a monthly bay rent annualizes and converts to $/SF/yr", () => {
  const r = bayRent(bay(1, { sf: 1_500, unit: "month", rent: 1_800 }));
  close(r.annual, 21_600);
  close(r.psf, 14.4, 1e-9);
});

test("with no vacant bays, today and fully leased match", () => {
  const i = { ...rollInv, bays: rollInv.bays.slice(0, 2) };
  assert.deepEqual(analyzeInvestment(fullyLeasedInputs(i), T7), analyzeInvestment(i, T7));
});

test("inputs saved before bays existed give the same results", () => {
  const old: Partial<InvestmentInputs> = { ...inv };
  delete old.useBays;
  delete old.bays;
  delete old.vacantReimbPsf;
  const a = analyzeInvestment(old as InvestmentInputs, T7);
  close(a.noi, 177_000);
  close(a.capRate, 8.85);
  const opened = buildInitial(savedDeal({ investment: old }), { coBrokePct: 50, yourSplitPct: 60 }).investment;
  assert.equal(opened.useBays, false);
  assert.deepEqual(opened.bays, []);
  assert.deepEqual(analyzeInvestment(opened, T7), a);
});

test("blank bays give $0 rent and no NaN", () => {
  const a = analyzeInvestment({ ...rollInv, bays: [newBay([]), bay(2, { unit: "month" }), bay(3, { vacant: true })] }, T7);
  assert.equal(a.baseRent, 0);
  assert.ok(Number.isFinite(a.noi));
});

test("changing a bay's unit converts both rents to the cent, or clears them without SF", () => {
  const m = convertBayUnit(bay(1, { sf: 1_500, rent: 14, marketRent: 15.01 }), "month");
  assert.equal(m.rent, 1_750);
  assert.equal(m.marketRent, 1_876.25);
  assert.equal(convertBayUnit(m, "psf_yr").rent, 14);
  const cleared = convertBayUnit(bay(1, { rent: 14, marketRent: 15 }), "month");
  assert.equal(cleared.rent, null);
  assert.equal(cleared.marketRent, null);
});

test("removing bays keeps the others' ids and always leaves one blank bay", () => {
  assert.deepEqual(removeBay(rollInv.bays, 2).map((b) => b.id), [1, 3]);
  const last = removeBay([bay(5, { sf: 100 })], 5);
  assert.equal(last.length, 1);
  assert.notEqual(last[0].id, 5);
  assert.equal(last[0].sf, null);
});

function savedDeal(analysis: unknown) {
  return {
    kind: "sale", squareFeet: null, askingPrice: null, noi: null, askingRatePsf: null,
    termMonths: null, escalationPct: null, commissionPct: null, analysis,
  };
}

test("bays survive a save and reload, including the typed total rent", () => {
  const saved = JSON.parse(JSON.stringify({ investment: { ...rollInv, grossRent: 51_000 } }));
  const opened = buildInitial(savedDeal(saved), { coBrokePct: 50, yourSplitPct: 60 }).investment;
  assert.deepEqual(opened, { ...rollInv, grossRent: 51_000 });
});
