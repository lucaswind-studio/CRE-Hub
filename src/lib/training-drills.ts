// Math drills. Pure: the same id and seed always give the same drill.
// Answers come from analyzer.ts wherever it has the math, so Training and the deal analyzer can't disagree.
import {
  analyzeCommission, analyzeInvestment, analyzeLease, annualDebtService, leaseSchedule, loanConstant,
  DEFAULT_INVESTMENT, DEFAULT_LEASE, DEFAULT_THRESHOLDS,
  type InvestmentInputs, type LeaseInputs,
} from "./analyzer";
import { fmtMoney, fmtNum, fmtPct } from "./format";
import type { ModuleKey } from "./training";

export type DrillInput = { label: string; value: string };
export type DrillStep = { label: string; value: string; op?: "+" | "−" | "=" | "×" | "÷"; strong?: boolean };
export type DrillChoice = { prompt: string; options: string[]; correct: string };

export type Drill = {
  id: DrillId;
  module: ModuleKey;
  question: string;
  inputs: DrillInput[];
  answer: number;
  answerText: string;
  unit: string; // shown beside the answer box
  tolerance: number; // how far off a typed answer may be, in the answer's own unit
  trap?: number; // what the common miss gives, when it lands close enough to be accepted by mistake
  choice?: DrillChoice; // some drills also ask for a pick
  steps: DrillStep[];
  miss: string;
  why: string;
};

type Solved = Pick<Drill, "inputs" | "answer" | "answerText" | "steps" | "choice" | "trap">;

type Def<I> = {
  module: ModuleKey;
  question: string;
  unit: string;
  tolerance?: number; // default: 1% of the answer
  miss: string;
  why: string;
  pick: (r: Picker) => I;
  solve: (i: I) => Solved;
};

// ---------- Random inputs ----------

/** Small seeded generator (mulberry32), so the server and the page agree on the numbers. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Picker {
  constructor(private random: () => number) {}
  /** A multiple of `step` from lo to hi, both included. */
  step(lo: number, hi: number, step: number): number {
    const first = Math.ceil(lo / step - 1e-9);
    const last = Math.floor(hi / step + 1e-9);
    const n = first + Math.floor(this.random() * (last - first + 1));
    return Number((n * step).toFixed(4));
  }
  of<T>(list: readonly T[]): T {
    return list[Math.floor(this.random() * list.length)];
  }
  /** Draw again until the numbers pass. */
  until<T>(draw: () => T, ok: (v: T) => boolean): T {
    for (let i = 0; i < 1000; i++) {
      const v = draw();
      if (ok(v)) return v;
    }
    throw new Error("No inputs fit this drill");
  }
}

// ---------- Shared bits ----------

const money = (n: number) => fmtMoney(n);
const cents = (n: number) => fmtMoney(n, 2);
const psf = (n: number) => `${cents(n)}/SF`;
const sf = (n: number) => `${fmtNum(n)} SF`;
/** 6% but 6.5% and 7.25%: no trailing zeros. */
const pct = (n: number) => `${Number(n.toFixed(2))}%`;
const times = (n: number) => `${n.toFixed(2)}x`;

const AMORT_YEARS = 25;
const CLOSING_PCT = 2;
const DEED_TAX_PER_100 = 0.7; // Florida, most counties
const SF_PER_ACRE = 43_560;
const LENDER_MIN_DSCR = 1.25;

const lease = (l: Partial<LeaseInputs>): LeaseInputs => ({
  ...DEFAULT_LEASE, escalationPct: 0, includeCommissionInNer: false, ...l,
});
const invest = (i: Partial<InvestmentInputs>, t: Partial<typeof DEFAULT_THRESHOLDS> = {}) =>
  analyzeInvestment({ ...DEFAULT_INVESTMENT, reservesPsf: 0, amortYears: AMORT_YEARS, closingCostsPct: CLOSING_PCT, ...i }, { ...DEFAULT_THRESHOLDS, ...t });

const CO_BROKE = [0, 50] as const;

const def = <I>(d: Def<I>) => d;

// ---------- The drills ----------

const DEFS = {
  // ---------- leasing ----------
  "nnn-monthly": def({
    module: "leasing",
    question: "What does the tenant pay per month?",
    unit: "$ per month",
    miss: "Leaving out the NNN charges.",
    why: "Tenants think in monthly checks, not $/SF.",
    pick: (r) => ({ sf: r.step(1200, 8000, 100), base: r.step(10, 18, 0.25), nnn: r.step(3, 6, 0.25) }),
    solve: (i) => {
      const total = i.base + i.nnn;
      const answer = (total * i.sf) / 12;
      return {
        inputs: [
          { label: "Space", value: sf(i.sf) },
          { label: "Base rent (per year)", value: psf(i.base) },
          { label: "NNN charges (per year)", value: psf(i.nnn) },
        ],
        answer,
        answerText: `${cents(answer)} per month`,
        steps: [
          { label: "Base rent", value: psf(i.base) },
          { op: "+", label: "NNN charges", value: psf(i.nnn) },
          { op: "=", label: "Total rate", value: psf(total) },
          { op: "×", label: "Space", value: sf(i.sf) },
          { op: "=", label: "Yearly cost", value: money(total * i.sf) },
          { op: "÷", label: "Months", value: "12" },
          { op: "=", label: "Monthly check", value: cents(answer), strong: true },
        ],
      };
    },
  }),

  "quote-compare": def({
    module: "leasing",
    question: "Which quote is cheaper, and by how much per year?",
    unit: "$ per year",
    miss: "Comparing the NNN base rate to the gross rate.",
    why: "You can't compare quotes until both include expenses.",
    pick: (r) => {
      const base = r.step(10, 15, 0.25);
      const nnn = r.step(3, 6, 0.25);
      return { sf: r.step(1200, 8000, 100), base, nnn, gross: base + nnn + r.of([-1, 1]) * r.step(0.25, 2, 0.25) };
    },
    solve: (i) => {
      const totalA = i.base + i.nnn;
      const diff = Math.abs(i.gross - totalA);
      const cheaper = totalA < i.gross ? "A" : "B";
      const [high, low] = cheaper === "A" ? [i.gross, totalA] : [totalA, i.gross];
      const answer = diff * i.sf;
      return {
        inputs: [
          { label: "Space", value: sf(i.sf) },
          { label: "Quote A", value: `${cents(i.base)} + ${cents(i.nnn)} NNN` },
          { label: "Quote B", value: `${cents(i.gross)} gross` },
        ],
        answer,
        answerText: `${cheaper} is cheaper by ${money(answer)} per year`,
        choice: { prompt: "Cheaper quote", options: ["A", "B"], correct: cheaper },
        steps: [
          { label: `Quote A total (${cents(i.base)} + ${cents(i.nnn)})`, value: psf(totalA) },
          { label: "Quote B total (gross)", value: psf(i.gross) },
          { label: `Higher total (${cheaper === "A" ? "B" : "A"})`, value: psf(high) },
          { op: "−", label: `Lower total (${cheaper})`, value: psf(low) },
          { op: "=", label: "Difference", value: psf(diff) },
          { op: "×", label: "Space", value: sf(i.sf) },
          { op: "=", label: `${cheaper} saves per year`, value: money(answer), strong: true },
        ],
      };
    },
  }),

  "escalated-rate": def({
    module: "leasing",
    question: "What is the rate in the year shown?",
    unit: "$ per SF",
    tolerance: 0.05,
    miss: "Adding the percent to year 1 each time instead of compounding.",
    why: "Bumps are where the landlord's growth comes from.",
    pick: (r) =>
      r.until(
        () => ({ base: r.step(10, 18, 0.25), bump: r.step(2, 5, 0.5), year: r.step(2, 5, 1) }),
        // From year 3, adding instead of compounding has to come out at least a cent lower to be told apart.
        (i) => i.year === 2 || compounded(i) - added(i) >= 0.01,
      ),
    solve: (i) => {
      const years = leaseSchedule(lease({ squareFeet: 1, baseRatePsf: i.base, escalationPct: i.bump, termMonths: 60 }));
      const answer = years[i.year - 1].ratePsf;
      return {
        inputs: [
          { label: "Year 1 rate", value: psf(i.base) },
          { label: "Yearly bump", value: pct(i.bump) },
          { label: "Find the rate in", value: `Year ${i.year}` },
        ],
        answer,
        answerText: psf(answer),
        trap: i.year > 2 ? added(i) : undefined,
        steps: years.slice(0, i.year).map((y, n) => ({
          op: n ? "×" : undefined,
          label: n ? `${(1 + i.bump / 100).toFixed(3)} = year ${y.year}` : "Year 1",
          value: psf(y.ratePsf),
          strong: y.year === i.year,
        })),
      };
    },
  }),

  "free-rent-cost": def({
    module: "leasing",
    question: "What does the free rent cost the landlord?",
    unit: "$",
    miss: "Using a year of rent instead of a month.",
    why: "Turns \"just two months\" into dollars.",
    pick: (r) => ({ sf: r.step(1500, 10_000, 100), base: r.step(10, 18, 0.25), free: r.step(1, 4, 1) }),
    solve: (i) => {
      const answer = leaseSchedule(lease({ squareFeet: i.sf, baseRatePsf: i.base, freeRentMonths: i.free }))
        .reduce((s, y) => s + y.freeRent, 0);
      return {
        inputs: [
          { label: "Space", value: sf(i.sf) },
          { label: "Base rent (per year)", value: psf(i.base) },
          { label: "Free rent", value: months(i.free) },
        ],
        answer,
        answerText: money(answer),
        steps: [
          { label: "Space", value: sf(i.sf) },
          { op: "×", label: "Base rent", value: psf(i.base) },
          { op: "=", label: "Rent for a year", value: money(i.sf * i.base) },
          { op: "÷", label: "Months", value: "12" },
          { op: "=", label: "Rent for a month", value: cents((i.sf * i.base) / 12) },
          { op: "×", label: "Free months", value: String(i.free) },
          { op: "=", label: "Cost of the free rent", value: money(answer), strong: true },
        ],
      };
    },
  }),

  ner: def({
    module: "leasing",
    question: "What is the net effective rent per SF per year, before commission?",
    unit: "$ per SF",
    miss: "Forgetting to divide by the number of years.",
    why: "The real rent behind a headline rate.",
    pick: (r) => ({
      sf: r.step(2000, 10_000, 100), base: r.step(10, 18, 0.25), term: r.of([36, 60]), free: r.step(1, 3, 1), ti: r.step(2, 8, 0.5),
    }),
    solve: (i) => {
      const a = analyzeLease(
        lease({ squareFeet: i.sf, baseRatePsf: i.base, termMonths: i.term, freeRentMonths: i.free, tiPsf: i.ti }), 0, DEFAULT_THRESHOLDS,
      );
      return {
        inputs: [
          { label: "Space", value: sf(i.sf) },
          { label: "Base rent (NNN, no bumps)", value: psf(i.base) },
          { label: "Term", value: months(i.term) },
          { label: "Free rent", value: months(i.free) },
          { label: "TI allowance", value: psf(i.ti) },
        ],
        answer: a.nerPsf,
        answerText: `${psf(a.nerPsf)} per year`,
        steps: [
          { label: `Rent over ${a.termYears} years`, value: money(a.scheduledRent) },
          { op: "−", label: "Free rent", value: money(a.freeRent) },
          { op: "−", label: "TI allowance", value: money(a.ti) },
          { op: "=", label: "What the landlord keeps", value: money(a.netConsideration) },
          { op: "÷", label: "Space", value: sf(i.sf) },
          { op: "÷", label: "Years", value: String(a.termYears) },
          { op: "=", label: "Net effective rent", value: psf(a.nerPsf), strong: true },
        ],
      };
    },
  }),

  "lease-commission": def({
    module: "leasing",
    question: "What do you take home?",
    unit: "$",
    miss: "Stopping at the gross fee.",
    why: "Shows how many small leases a year your goal takes.",
    pick: (r) => ({
      sf: r.step(1500, 10_000, 100), base: r.step(10, 18, 0.25), term: r.of([36, 60]),
      fee: r.step(4, 6, 0.5), coBroke: r.of(CO_BROKE), split: r.step(50, 70, 5),
    }),
    solve: (i) => {
      const schedule = leaseSchedule(lease({ squareFeet: i.sf, baseRatePsf: i.base, termMonths: i.term }));
      const c = analyzeCommission(
        { basis: "lease_gross", pct: i.fee, tier2Pct: null, tier2AfterYears: null, coBrokePct: i.coBroke, yourSplitPct: i.split }, { schedule },
      );
      return {
        inputs: [
          { label: "Space", value: sf(i.sf) },
          { label: "Base rent (no bumps)", value: psf(i.base) },
          { label: "Term", value: months(i.term) },
          { label: "Fee on total rent", value: pct(i.fee) },
          { label: "Co-broke share", value: i.coBroke ? pct(i.coBroke) : "None" },
          { label: "Your split", value: pct(i.split) },
        ],
        answer: c.yourNet,
        answerText: money(c.yourNet),
        steps: [{ label: `Rent over ${i.term / 12} years`, value: money(c.dealValue) }, ...commissionSteps(c, i)],
      };
    },
  }),

  "lease-payback": def({
    module: "leasing",
    question: "In which month does the landlord recover the TI?",
    unit: "month number",
    tolerance: 1,
    miss: "Forgetting that free months collect nothing.",
    why: "Why owners resist TI on short terms.",
    pick: (r) =>
      r.until(
        () => ({ sf: r.step(2000, 10_000, 100), base: r.step(10, 18, 0.25), free: r.step(0, 3, 1), ti: r.step(3, 10, 0.5) }),
        // Skip the rare inputs where rounding inside the analyzer lands a month past what the steps show.
        (i) => payback(i).paybackMonths === i.free + Math.ceil(i.ti / (i.base / 12) - 1e-9),
      ),
    solve: (i) => {
      const a = payback(i);
      const monthly = (i.sf * i.base) / 12;
      return {
        inputs: [
          { label: "Space", value: sf(i.sf) },
          { label: "Base rent (no bumps)", value: psf(i.base) },
          { label: "Term", value: months(PAYBACK_TERM) },
          { label: "Free rent", value: i.free ? months(i.free) : "None" },
          { label: "TI allowance", value: psf(i.ti) },
          { label: "Commission", value: "Leave out" },
        ],
        answer: a.paybackMonths,
        answerText: `Month ${a.paybackMonths}`,
        steps: [
          { label: "TI to recover", value: money(a.ti) },
          { op: "÷", label: "Monthly rent", value: cents(monthly) },
          { op: "=", label: "Months of paid rent needed", value: fmtNum(a.ti / monthly, 1) },
          { label: "Rounded up to a full month", value: String(a.paybackMonths - i.free) },
          { op: "+", label: "Free months (no rent)", value: String(i.free) },
          { op: "=", label: "Paid back in", value: `Month ${a.paybackMonths}`, strong: true },
        ],
      };
    },
  }),

  // ---------- sales ----------
  noi: def({
    module: "sales",
    question: "What is the NOI?",
    unit: "$ per year",
    miss: "Subtracting the mortgage. It isn't an operating expense.",
    why: "Every value and loan number starts here.",
    pick: (r) => {
      const rent = r.step(80_000, 300_000, 1000);
      return {
        rent,
        reimb: r.step(rent * 0.2, rent * 0.35, 500),
        vacancy: r.step(5, 10, 1),
        opex: r.step(rent * 0.25, rent * 0.4, 500),
      };
    },
    solve: (i) => {
      const a = invest({ grossRent: i.rent, reimbursements: i.reimb, vacancyPct: i.vacancy, opex: i.opex });
      return {
        inputs: [
          { label: "Rent (per year)", value: money(i.rent) },
          { label: "Reimbursements", value: money(i.reimb) },
          { label: "Vacancy, on all income", value: pct(i.vacancy) },
          { label: "Operating expenses", value: money(i.opex) },
        ],
        answer: a.noi,
        answerText: money(a.noi),
        steps: [
          { label: "Rent", value: money(i.rent) },
          { op: "+", label: "Reimbursements", value: money(i.reimb) },
          { op: "=", label: "Potential income", value: money(a.potentialGross) },
          { op: "−", label: `Vacancy (${pct(i.vacancy)})`, value: money(a.vacancyLoss) },
          { op: "=", label: "Effective income", value: money(a.egi) },
          { op: "−", label: "Operating expenses", value: money(i.opex) },
          { op: "=", label: "NOI", value: money(a.noi), strong: true },
        ],
      };
    },
  }),

  "value-from-cap": def({
    module: "sales",
    question: "What is it worth at this cap rate?",
    unit: "$",
    miss: "Multiplying instead of dividing.",
    why: "The quickest value check on a leased building.",
    pick: (r) => ({ noi: r.step(50_000, 300_000, 1000), cap: r.step(6, 9, 0.25) }),
    solve: (i) => {
      const answer = invest({ noiOverride: i.noi }, { marketCapRate: i.cap }).maxPriceAtMarketCap;
      return {
        inputs: [{ label: "NOI", value: money(i.noi) }, { label: "Cap rate", value: pct(i.cap) }],
        answer,
        answerText: money(answer),
        steps: [
          { label: "NOI", value: money(i.noi) },
          { op: "÷", label: `Cap rate (${pct(i.cap)})`, value: (i.cap / 100).toFixed(4) },
          { op: "=", label: "Value", value: money(answer), strong: true },
        ],
      };
    },
  }),

  "cap-rate": def({
    module: "sales",
    question: "What is the cap rate?",
    unit: "%",
    tolerance: 0.05,
    miss: "Dividing price by NOI.",
    why: "Lets you compare buildings of any size.",
    pick: (r) => {
      const price = r.step(750_000, 4_000_000, 25_000);
      return { price, noi: r.step(price * 0.055, price * 0.09, 250) };
    },
    solve: (i) => {
      const answer = invest({ price: i.price, noiOverride: i.noi }).capRate;
      return {
        inputs: [{ label: "Price", value: money(i.price) }, { label: "NOI", value: money(i.noi) }],
        answer,
        answerText: fmtPct(answer),
        steps: [
          { label: "NOI", value: money(i.noi) },
          { op: "÷", label: "Price", value: money(i.price) },
          { op: "=", label: "As a decimal", value: (answer / 100).toFixed(4) },
          { op: "×", label: "To a percent", value: "100" },
          { op: "=", label: "Cap rate", value: fmtPct(answer), strong: true },
        ],
      };
    },
  }),

  "rent-gap-value": def({
    module: "sales",
    question: "Rents move to market. How much value does that add?",
    unit: "$",
    miss: "Stopping at the yearly rent and not dividing by the cap rate.",
    why: "The best reason for an owner to review rents before selling.",
    pick: (r) => {
      const inPlace = r.step(7, 11, 0.25);
      return { sf: r.step(5000, 25_000, 100), inPlace, market: inPlace + r.step(1, 4, 0.25), cap: r.step(6, 9, 0.25) };
    },
    solve: (i) => {
      const gap = i.market - i.inPlace;
      const answer = (gap * i.sf) / (i.cap / 100);
      return {
        inputs: [
          { label: "Space", value: sf(i.sf) },
          { label: "Rent in place (NNN)", value: psf(i.inPlace) },
          { label: "Market rent (NNN)", value: psf(i.market) },
          { label: "Cap rate", value: pct(i.cap) },
        ],
        answer,
        answerText: money(answer),
        steps: [
          { label: "Market rent", value: psf(i.market) },
          { op: "−", label: "Rent in place", value: psf(i.inPlace) },
          { op: "=", label: "Gap", value: psf(gap) },
          { op: "×", label: "Space", value: sf(i.sf) },
          { op: "=", label: "Extra rent per year", value: money(gap * i.sf) },
          { op: "÷", label: `Cap rate (${pct(i.cap)})`, value: (i.cap / 100).toFixed(4) },
          { op: "=", label: "Added value", value: money(answer), strong: true },
        ],
      };
    },
  }),

  dscr: def({
    module: "sales",
    question: `What is the DSCR, and does it clear ${LENDER_MIN_DSCR}x?`,
    unit: "x",
    tolerance: 0.02,
    miss: "Flipping the fraction.",
    why: "Under the lender's minimum, the loan shrinks or dies.",
    pick: (r) => {
      const loan = r.step(500_000, 2_500_000, 25_000);
      const rate = r.step(5.5, 8, 0.25);
      const service = annualDebtService(loan, rate, AMORT_YEARS);
      const noi = r.until(
        () => r.step(service, service * 1.6, 500),
        (n) => Math.abs(n / service - LENDER_MIN_DSCR) >= 0.03,
      );
      return { loan, rate, noi };
    },
    solve: (i) => {
      const service = annualDebtService(i.loan, i.rate, AMORT_YEARS);
      const answer = i.noi / service;
      const clears = answer >= LENDER_MIN_DSCR;
      return {
        inputs: [
          { label: "NOI", value: money(i.noi) },
          { label: "Loan", value: `${money(i.loan)} at ${pct(i.rate)}, ${AMORT_YEARS} years` },
          { label: "Annual debt service", value: money(service) },
        ],
        answer,
        answerText: `${times(answer)}, ${clears ? "clears" : "doesn't clear"} ${LENDER_MIN_DSCR}x`,
        choice: { prompt: `Clears ${LENDER_MIN_DSCR}x?`, options: ["Yes", "No"], correct: clears ? "Yes" : "No" },
        steps: [
          { label: "NOI", value: money(i.noi) },
          { op: "÷", label: "Annual debt service", value: money(service) },
          { op: "=", label: "DSCR", value: times(answer), strong: true },
          { label: "Lender's minimum", value: `${LENDER_MIN_DSCR}x` },
        ],
      };
    },
  }),

  "max-loan": def({
    module: "sales",
    question: "What is the largest loan this NOI supports?",
    unit: "$",
    miss: "Forgetting to divide by the DSCR first.",
    why: "Often this, not LTV, sets the buyer's price.",
    pick: (r) => ({ noi: r.step(50_000, 300_000, 1000), dscr: r.step(1.2, 1.35, 0.05), rate: r.step(5.5, 8, 0.25) }),
    solve: (i) => {
      const answer = invest({ noiOverride: i.noi, interestRatePct: i.rate }, { minDscr: i.dscr }).maxLoanForDscr;
      const constant = fmtPct(loanConstant(i.rate, AMORT_YEARS) * 100);
      return {
        inputs: [
          { label: "NOI", value: money(i.noi) },
          { label: "Minimum DSCR", value: times(i.dscr) },
          { label: `Loan constant (${pct(i.rate)}, ${AMORT_YEARS} years)`, value: constant },
        ],
        answer,
        answerText: money(answer),
        steps: [
          { label: "NOI", value: money(i.noi) },
          { op: "÷", label: "Minimum DSCR", value: times(i.dscr) },
          { op: "=", label: "Most the loan can cost per year", value: money(i.noi / i.dscr) },
          { op: "÷", label: "Loan constant", value: constant },
          { op: "=", label: "Largest loan (unrounded constant)", value: money(answer), strong: true },
        ],
      };
    },
  }),

  "cash-on-cash": def({
    module: "sales",
    question: "What is the buyer's cash-on-cash return?",
    unit: "%",
    tolerance: 0.1,
    miss: "Dividing by price instead of cash invested.",
    why: "What an investor compares against other uses of the money.",
    pick: (r) => {
      const price = r.step(750_000, 3_000_000, 25_000);
      return { price, noi: r.step(price * 0.065, price * 0.09, 500), ltv: r.step(60, 70, 5), rate: r.step(5.5, 8, 0.25) };
    },
    solve: (i) => {
      const a = invest({ price: i.price, noiOverride: i.noi, ltvPct: i.ltv, interestRatePct: i.rate });
      return {
        inputs: [
          { label: "Price", value: money(i.price) },
          { label: "NOI", value: money(i.noi) },
          { label: "Loan", value: `${pct(i.ltv)} of price at ${pct(i.rate)}` },
          { label: "Annual debt service", value: money(a.debtService) },
          { label: `Total cash in (with ${pct(CLOSING_PCT)} closing)`, value: money(a.equity) },
        ],
        answer: a.cashOnCash,
        answerText: fmtPct(a.cashOnCash),
        steps: [
          { label: "NOI", value: money(i.noi) },
          { op: "−", label: "Annual debt service", value: money(a.debtService) },
          { op: "=", label: "Cash flow", value: money(a.cashFlow) },
          { op: "÷", label: "Total cash in", value: money(a.equity) },
          { op: "=", label: "Cash-on-cash", value: fmtPct(a.cashOnCash), strong: true },
        ],
      };
    },
  }),

  "debt-yield": def({
    module: "sales",
    question: "What is the debt yield?",
    unit: "%",
    tolerance: 0.05,
    miss: "Using the price instead of the loan.",
    why: "The lender's risk check that ignores interest rate.",
    pick: (r) => {
      const loan = r.step(500_000, 2_500_000, 25_000);
      return { loan, noi: r.step(loan * 0.07, loan * 0.12, 500) };
    },
    solve: (i) => {
      const answer = (i.noi / i.loan) * 100;
      return {
        inputs: [{ label: "Loan", value: money(i.loan) }, { label: "NOI", value: money(i.noi) }],
        answer,
        answerText: fmtPct(answer),
        steps: [
          { label: "NOI", value: money(i.noi) },
          { op: "÷", label: "Loan", value: money(i.loan) },
          { op: "=", label: "Debt yield", value: fmtPct(answer), strong: true },
        ],
      };
    },
  }),

  // ---------- owners ----------
  "seller-net": def({
    module: "owners",
    question: "What does the seller walk away with before income tax?",
    unit: "$",
    miss: "Forgetting the deed tax or the payoff.",
    why: "Owners decide on the net, not the price.",
    pick: (r) => {
      const price = r.step(750_000, 3_000_000, 25_000);
      return { price, fee: r.step(4, 6, 0.5), payoff: r.step(0, price * 0.5, 25_000) };
    },
    solve: (i) => {
      const fee = i.price * (i.fee / 100);
      const deedTax = (i.price / 100) * DEED_TAX_PER_100;
      const answer = i.price - fee - deedTax - i.payoff;
      return {
        inputs: [
          { label: "Price", value: money(i.price) },
          { label: "Total fee", value: pct(i.fee) },
          { label: "Loan payoff", value: i.payoff ? money(i.payoff) : "None" },
          { label: "Florida deed tax", value: `${cents(DEED_TAX_PER_100)} per $100` },
        ],
        answer,
        answerText: money(answer),
        steps: [
          { label: "Price", value: money(i.price) },
          { op: "−", label: `Fee (${pct(i.fee)})`, value: money(fee) },
          { op: "−", label: "Deed tax", value: money(deedTax) },
          { op: "−", label: "Loan payoff", value: money(i.payoff) },
          { op: "=", label: "Seller's net", value: money(answer), strong: true },
        ],
      };
    },
  }),

  "price-psf": def({
    module: "owners",
    question: "At this price per SF, what does the building come to?",
    unit: "$",
    miss: "Using tax-roll gross SF instead of enclosed SF.",
    why: "A few hundred extra SF can move your number by tens of thousands.",
    pick: (r) => ({ sf: r.step(4000, 25_000, 100), rate: r.step(100, 200, 5) }),
    solve: (i) => {
      const answer = i.sf * i.rate;
      return {
        inputs: [{ label: "Enclosed space", value: sf(i.sf) }, { label: "Price per SF", value: money(i.rate) }],
        answer,
        answerText: money(answer),
        steps: [
          { label: "Enclosed space", value: sf(i.sf) },
          { op: "×", label: "Price per SF", value: money(i.rate) },
          { op: "=", label: "Price", value: money(answer), strong: true },
        ],
      };
    },
  }),

  "sale-commission": def({
    module: "owners",
    question: "What do you take home on this sale?",
    unit: "$",
    // Taking the split first gives the same number, so the real miss is skipping one of the two.
    miss: "Skipping a step. Take off the co-broke share first, then apply your split to what's left.",
    why: "Connects listings to your income goal.",
    pick: (r) => ({
      price: r.step(750_000, 3_000_000, 25_000), fee: r.step(3, 6, 0.5), coBroke: r.of(CO_BROKE), split: r.step(50, 70, 5),
    }),
    solve: (i) => {
      const c = analyzeCommission(
        { basis: "price", pct: i.fee, tier2Pct: null, tier2AfterYears: null, coBrokePct: i.coBroke, yourSplitPct: i.split }, { price: i.price },
      );
      return {
        inputs: [
          { label: "Price", value: money(i.price) },
          { label: "Total fee", value: pct(i.fee) },
          { label: "Co-broke share", value: i.coBroke ? pct(i.coBroke) : "None" },
          { label: "Your split", value: pct(i.split) },
        ],
        answer: c.yourNet,
        answerText: money(c.yourNet),
        steps: [{ label: "Price", value: money(i.price) }, ...commissionSteps(c, i)],
      };
    },
  }),

  // ---------- buildings ----------
  "site-coverage": def({
    module: "buildings",
    question: "What percent of the site does the building cover?",
    unit: "%",
    tolerance: 0.5,
    miss: "Not converting acres to SF.",
    why: "Low coverage can mean room for trucks, storage or expansion.",
    pick: (r) => {
      const building = r.step(5000, 40_000, 100);
      return { building, acres: r.step(building / 0.5 / SF_PER_ACRE, building / 0.2 / SF_PER_ACRE, 0.05) };
    },
    solve: (i) => {
      const land = i.acres * SF_PER_ACRE;
      const answer = (i.building / land) * 100;
      return {
        inputs: [
          { label: "Building footprint", value: sf(i.building) },
          { label: "Land", value: `${Number(i.acres.toFixed(2))} acres` },
        ],
        answer,
        answerText: fmtPct(answer, 1),
        steps: [
          { label: "Land", value: `${Number(i.acres.toFixed(2))} acres` },
          { op: "×", label: "One acre", value: sf(SF_PER_ACRE) },
          { op: "=", label: "Land in SF", value: sf(land) },
          { label: "Building", value: sf(i.building) },
          { op: "÷", label: "Land in SF", value: sf(land) },
          { op: "=", label: "Site coverage", value: fmtPct(answer, 1), strong: true },
        ],
      };
    },
  }),

  "parking-ratio": def({
    module: "buildings",
    question: "How many parking spaces per 1,000 SF?",
    unit: "per 1,000 SF",
    tolerance: 0.05,
    miss: "Dividing SF by spaces.",
    why: "Service tenants often fail on parking before price.",
    pick: (r) => {
      const building = r.step(5000, 30_000, 100);
      return { building, spaces: r.step(building / 1000, (building / 1000) * 4, 1) };
    },
    solve: (i) => {
      const answer = i.spaces / (i.building / 1000);
      return {
        inputs: [{ label: "Parking spaces", value: String(i.spaces) }, { label: "Building", value: sf(i.building) }],
        answer,
        answerText: `${fmtNum(answer, 2)} per 1,000 SF`,
        steps: [
          { label: "Building", value: sf(i.building) },
          { op: "÷", label: "Thousands", value: "1,000" },
          { op: "=", label: "Thousands of SF", value: fmtNum(i.building / 1000, 1) },
          { label: "Spaces", value: String(i.spaces) },
          { op: "÷", label: "Thousands of SF", value: fmtNum(i.building / 1000, 1) },
          { op: "=", label: "Parking ratio", value: fmtNum(answer, 2), strong: true },
        ],
      };
    },
  }),
};

const PAYBACK_TERM = 60;

function payback(i: { sf: number; base: number; free: number; ti: number }) {
  return analyzeLease(
    lease({ squareFeet: i.sf, baseRatePsf: i.base, termMonths: PAYBACK_TERM, freeRentMonths: i.free, tiPsf: i.ti }), 0, DEFAULT_THRESHOLDS,
  );
}

type Bumps = { base: number; bump: number; year: number };
const compounded = (i: Bumps) => i.base * Math.pow(1 + i.bump / 100, i.year - 1);
const added = (i: Bumps) => i.base * (1 + (i.bump / 100) * (i.year - 1));

function months(n: number): string {
  return `${n} ${n === 1 ? "month" : "months"}`;
}

function commissionSteps(c: ReturnType<typeof analyzeCommission>, i: { fee: number; coBroke: number; split: number }): DrillStep[] {
  return [
    { op: "×", label: "Fee", value: pct(i.fee) },
    { op: "=", label: "Gross fee", value: money(c.gross) },
    { op: "−", label: `Co-broke share (${pct(i.coBroke)})`, value: money(c.coBroke) },
    { op: "=", label: "Your side", value: money(c.yourSide) },
    { op: "×", label: "Your split", value: pct(i.split) },
    { op: "=", label: "You take home", value: money(c.yourNet), strong: true },
  ];
}

// ---------- Public API ----------

export type DrillId = keyof typeof DEFS;
type InputsOf<K extends DrillId> = Parameters<(typeof DEFS)[K]["solve"]>[0];

export const DRILL_IDS = Object.keys(DEFS) as DrillId[];

export function isDrillId(v: string): v is DrillId {
  return Object.hasOwn(DEFS, v);
}

export function drillModule(id: DrillId): ModuleKey {
  return DEFS[id].module;
}

export function drillQuestion(id: DrillId): string {
  return DEFS[id].question;
}

/** One set of numbers per drill per day, so a session can be reopened, or a miss shown again, with the same numbers. */
export function dailySeed(dateISO: string, id: DrillId): number {
  let h = 0x811c9dc5; // FNV-1a
  for (const ch of `${dateISO} ${id}`) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193);
  return h >>> 0;
}

/** Builds a drill from exact inputs. Tests use it for the worked examples. */
export function buildDrill<K extends DrillId>(id: K, inputs: InputsOf<K>): Drill {
  const d = DEFS[id] as unknown as Def<InputsOf<K>>;
  const solved = d.solve(inputs);
  return {
    id, module: d.module, question: d.question, unit: d.unit, miss: d.miss, why: d.why,
    tolerance: d.tolerance ?? Math.abs(solved.answer) * 0.01,
    ...solved,
  };
}

export function makeDrill(id: DrillId, seed: number): Drill {
  const d = DEFS[id] as unknown as Def<InputsOf<DrillId>>;
  return buildDrill(id, d.pick(new Picker(seeded(seed))));
}

/**
 * Right when the number is close enough and, if the drill also asks for a pick, that's right too.
 * A number nearer to the common miss than to the answer is wrong, even inside the tolerance.
 */
export function checkDrill(d: Pick<Drill, "answer" | "tolerance" | "choice" | "trap">, typed: number, picked: string | null): boolean {
  if (d.trap != null && Math.abs(typed - d.trap) < Math.abs(typed - d.answer)) return false;
  return Math.abs(typed - d.answer) <= d.tolerance + 1e-9 && (!d.choice || picked === d.choice.correct);
}
