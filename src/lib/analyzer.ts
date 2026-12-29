// Pure deal math. No React, no DB: used by the live analyzer UI and by tests.

export type Thresholds = {
  minDscr: number; // e.g. 1.25
  marketCapRate: number | null; // % — set by the broker; no default
  minCashOnCash: number; // %
  maxLtv: number; // %
  minDebtYield: number; // %
  minNerPctOfAsking: number; // % of year-1 asking rent
};

export const DEFAULT_THRESHOLDS: Thresholds = {
  minDscr: 1.25,
  marketCapRate: null,
  minCashOnCash: 8,
  maxLtv: 75,
  minDebtYield: 9,
  minNerPctOfAsking: 85,
};

export type Flag = "good" | "warn" | "bad" | "none";

// ---------- Property / investment ----------

/** Rent is quoted per SF per year, or per month for the whole bay. */
export type RentUnit = "psf_yr" | "month";

export type Bay = {
  id: number; // stable; used as the React key
  sf: number | null;
  unit: RentUnit; // applies to both rent and marketRent
  rent: number | null; // contract rent, kept while the bay is marked vacant
  vacant: boolean;
  marketRent: number | null; // used only while vacant
  tenant: string; // reference only
  leaseEnd: string; // YYYY-MM-DD or "", reference only
};

export type InvestmentInputs = {
  price: number;
  squareFeet: number;
  grossRent: number; // annual scheduled base rent ($), as typed; ignored while useBays is on
  useBays: boolean; // take base rent from the bay list instead of grossRent
  bays: Bay[];
  vacantReimbPsf: number; // $/SF/yr recovered from vacant bays once leased (Fully leased case only)
  reimbursements: number; // annual expense recoveries from tenants ($), e.g. NNN
  otherIncome: number; // annual ($)
  vacancyPct: number; // % of potential gross income
  opex: number; // annual operating expenses ($), incl. taxes, insurance, CAM, mgmt
  reservesPsf: number; // annual capital reserves $/SF (deducted below NOI)
  ltvPct: number; // %
  interestRatePct: number; // %
  amortYears: number; // 0 = interest-only
  closingCostsPct: number; // % of price
  upfrontCapex: number; // $
  noiOverride: number | null; // when set, NOI is entered directly instead of built up
};

export const DEFAULT_INVESTMENT: InvestmentInputs = {
  price: 0,
  squareFeet: 0,
  grossRent: 0,
  useBays: false,
  bays: [],
  vacantReimbPsf: 0,
  reimbursements: 0,
  otherIncome: 0,
  vacancyPct: 5,
  opex: 0,
  reservesPsf: 0.15,
  ltvPct: 65,
  interestRatePct: 6.5,
  amortYears: 25,
  closingCostsPct: 2,
  upfrontCapex: 0,
  noiOverride: null,
};

/** Annual debt service for a fully amortizing (or interest-only) loan with monthly payments. */
export function annualDebtService(loan: number, ratePct: number, amortYears: number): number {
  if (loan <= 0) return 0;
  const r = ratePct / 100 / 12;
  if (amortYears <= 0) return loan * (ratePct / 100);
  const n = amortYears * 12;
  if (r === 0) return (loan / n) * 12;
  return ((loan * r) / (1 - Math.pow(1 + r, -n))) * 12;
}

/** Debt service per $1 of loan per year (the "loan constant"). */
export function loanConstant(ratePct: number, amortYears: number): number {
  return annualDebtService(1, ratePct, amortYears);
}

const div = (a: number, b: number) => (b ? a / b : NaN);

// ---------- Rent roll by bay ----------

/** Blank, negative or non-finite entries count as 0. */
const amount = (n: number | null | undefined) => (n != null && Number.isFinite(n) && n > 0 ? n : 0);

/** A blank bay whose id is not used by any bay in the list. */
export function newBay(bays: Bay[]): Bay {
  const id = bays.reduce((max, b) => Math.max(max, b.id), 0) + 1;
  return { id, sf: null, unit: "psf_yr", rent: null, vacant: false, marketRent: null, tenant: "", leaseEnd: "" };
}

/** Removes a bay; removing the last one leaves a single blank bay (with a new id). */
export function removeBay(bays: Bay[], id: number): Bay[] {
  const rest = bays.filter((b) => b.id !== id);
  return rest.length ? rest : [newBay(bays)];
}

export function bayHasData(b: Bay): boolean {
  return b.sf != null || b.rent != null || b.marketRent != null || b.vacant || b.tenant.trim() !== "" || b.leaseEnd !== "";
}

/**
 * Rent for one bay in every unit: contract rent if occupied, market rent if vacant.
 * psf is NaN when SF is blank.
 */
export function bayRent(b: Bay) {
  const sf = amount(b.sf);
  const rent = amount(b.vacant ? b.marketRent : b.rent);
  const annual = b.unit === "month" ? rent * 12 : sf * rent;
  return { annual, monthly: annual / 12, psf: div(annual, sf) };
}

/** Switches a bay's rent unit, converting both rents to the cent. Without SF they can't be converted, so they clear. */
export function convertBayUnit(b: Bay, unit: RentUnit): Bay {
  if (unit === b.unit) return b;
  const sf = amount(b.sf);
  const convert = (rent: number | null) => {
    if (rent == null || !sf) return null;
    const raw = unit === "month" ? (rent * sf) / 12 : (rent * 12) / sf;
    return Math.round(raw * 100) / 100;
  };
  return { ...b, unit, rent: convert(b.rent), marketRent: convert(b.marketRent) };
}

export function summarizeBays(bays: Bay[]) {
  let totalSf = 0, occupiedSf = 0, vacantCount = 0, rentToday = 0, rentFullyLeased = 0;
  for (const b of bays) {
    const sf = amount(b.sf);
    const { annual } = bayRent(b);
    totalSf += sf;
    rentFullyLeased += annual;
    if (b.vacant) vacantCount++;
    else {
      occupiedSf += sf;
      rentToday += annual;
    }
  }
  return {
    totalSf,
    occupiedSf,
    vacantSf: totalSf - occupiedSf,
    vacantCount,
    occupiedPct: div(occupiedSf, totalSf) * 100,
    rentToday,
    rentFullyLeased,
    avgOccupiedPsf: div(rentToday, occupiedSf),
  };
}

/** The same deal with every vacant bay leased at its market rent. */
export function fullyLeasedInputs(i: InvestmentInputs): InvestmentInputs {
  if (!i.useBays) return i;
  const s = summarizeBays(i.bays);
  return {
    ...i,
    useBays: false,
    grossRent: s.rentFullyLeased,
    reimbursements: i.reimbursements + amount(i.vacantReimbPsf) * s.vacantSf,
  };
}

/** Today vs. Fully leased, both from analyzeInvestment. */
export function compareFullyLeased(i: InvestmentInputs, t: Thresholds) {
  const today = analyzeInvestment(i, t);
  const leased = analyzeInvestment(fullyLeasedInputs(i), t);
  const row = (key: "baseRent" | "noi" | "capRate" | "dscr" | "cashOnCash" | "maxPriceAtMarketCap") => ({
    today: today[key],
    leased: leased[key],
    diff: leased[key] - today[key],
  });
  return {
    baseRent: row("baseRent"),
    noi: row("noi"),
    capRate: row("capRate"),
    dscr: row("dscr"),
    cashOnCash: row("cashOnCash"),
    valueAtMarketCap: row("maxPriceAtMarketCap"),
  };
}

export function analyzeInvestment(i: InvestmentInputs, t: Thresholds) {
  const baseRent = i.useBays ? summarizeBays(i.bays).rentToday : i.grossRent;
  const potentialGross = baseRent + i.reimbursements + i.otherIncome;
  const vacancyLoss = potentialGross * (i.vacancyPct / 100);
  const egi = potentialGross - vacancyLoss;
  const noi = i.noiOverride != null ? i.noiOverride : egi - i.opex;
  const reserves = i.reservesPsf * i.squareFeet;

  const capRate = div(noi, i.price) * 100;
  const pricePsf = div(i.price, i.squareFeet);
  const loan = i.price * (i.ltvPct / 100);
  const debtService = annualDebtService(loan, i.interestRatePct, i.amortYears);
  const dscr = div(noi, debtService);
  const debtYield = div(noi, loan) * 100;
  const cashFlow = noi - reserves - debtService;
  const closingCosts = i.price * (i.closingCostsPct / 100);
  const equity = i.price - loan + closingCosts + i.upfrontCapex;
  const cashOnCash = div(cashFlow, equity) * 100;
  const breakEvenOccupancy = i.noiOverride != null ? NaN : div(i.opex + reserves + debtService, potentialGross) * 100;
  const expenseRatio = div(i.opex, egi) * 100;

  // Breakpoints: where does the deal stop working?
  const k = loanConstant(i.interestRatePct, i.amortYears);
  const ltv = i.ltvPct / 100;
  // Price at which the cap rate equals market.
  const maxPriceAtMarketCap = t.marketCapRate ? noi / (t.marketCapRate / 100) : NaN;
  // Price at which DSCR hits the minimum, holding LTV constant: NOI / (P·LTV·k) = minDscr.
  const maxPriceForDscr = ltv > 0 && k > 0 ? noi / (t.minDscr * ltv * k) : NaN;
  // Price at which cash-on-cash hits the target, holding LTV/costs constant.
  //   (NOI − R − P·LTV·k) / (P·(1 − LTV + cc) + capex) = c  →  solve for P
  const c = t.minCashOnCash / 100;
  const cc = i.closingCostsPct / 100;
  const denom = ltv * k + c * (1 - ltv + cc);
  const maxPriceForCoc = denom > 0 ? (noi - reserves - c * i.upfrontCapex) / denom : NaN;
  // How far NOI can fall before DSCR breaks the minimum.
  const noiCushionPct = debtService > 0 ? (1 - (t.minDscr * debtService) / noi) * 100 : NaN;
  // Max loan the NOI supports at min DSCR.
  const maxLoanForDscr = k > 0 ? noi / (t.minDscr * k) : NaN;

  const flags = {
    capRate: flagCapRate(capRate, t.marketCapRate),
    dscr: debtService > 0 ? flagMin(dscr, t.minDscr, 0.1) : ("none" as Flag),
    cashOnCash: flagMin(cashOnCash, t.minCashOnCash, 1.5),
    ltv: i.ltvPct > t.maxLtv ? ("bad" as Flag) : i.ltvPct > t.maxLtv - 5 ? ("warn" as Flag) : ("good" as Flag),
    debtYield: loan > 0 ? flagMin(debtYield, t.minDebtYield, 1) : ("none" as Flag),
    cashFlow: !Number.isFinite(cashFlow) ? ("none" as Flag) : cashFlow < 0 ? ("bad" as Flag) : ("good" as Flag),
    breakEven:
      !Number.isFinite(breakEvenOccupancy) ? ("none" as Flag)
      : breakEvenOccupancy > 90 ? ("bad" as Flag)
      : breakEvenOccupancy > 80 ? ("warn" as Flag)
      : ("good" as Flag),
  };

  return {
    baseRent, potentialGross, vacancyLoss, egi, noi, reserves, capRate, pricePsf, loan, debtService, dscr,
    debtYield, cashFlow, closingCosts, equity, cashOnCash, breakEvenOccupancy, expenseRatio,
    maxPriceAtMarketCap, maxPriceForDscr, maxPriceForCoc, maxLoanForDscr, noiCushionPct, flags,
  };
}

function flagMin(value: number, min: number, warnBand: number): Flag {
  if (!Number.isFinite(value)) return "none";
  if (value < min) return "bad";
  if (value < min + warnBand) return "warn";
  return "good";
}

function flagCapRate(capRate: number, market: number | null): Flag {
  if (!Number.isFinite(capRate) || market == null) return "none";
  if (capRate < market - 0.25) return "bad";
  if (capRate < market) return "warn";
  return "good";
}

// ---------- Lease economics ----------

export type LeaseInputs = {
  squareFeet: number;
  baseRatePsf: number; // year-1 annual $/SF
  termMonths: number;
  escalationPct: number; // annual bump, %
  freeRentMonths: number; // at start of term
  tiPsf: number; // tenant improvement allowance $/SF
  otherLandlordCosts: number; // $ lump sum (legal, landlord work, etc.)
  landlordOpexPsf: number; // $/SF/yr the landlord absorbs (gross/MG); 0 for NNN
  discountRatePct: number; // for NPV-based NER
  includeCommissionInNer: boolean;
};

export const DEFAULT_LEASE: LeaseInputs = {
  squareFeet: 0,
  baseRatePsf: 0,
  termMonths: 60,
  escalationPct: 3,
  freeRentMonths: 0,
  tiPsf: 0,
  otherLandlordCosts: 0,
  landlordOpexPsf: 0,
  discountRatePct: 8,
  includeCommissionInNer: true,
};

export type LeaseYear = {
  year: number;
  months: number;
  ratePsf: number;
  scheduledRent: number;
  freeRent: number;
  netRent: number;
};

export function leaseSchedule(l: LeaseInputs): LeaseYear[] {
  const years: LeaseYear[] = [];
  const term = Math.max(0, Math.round(l.termMonths));
  for (let m = 0; m < term; m++) {
    const y = Math.floor(m / 12);
    const rate = l.baseRatePsf * Math.pow(1 + l.escalationPct / 100, y);
    const monthly = (rate * l.squareFeet) / 12;
    const free = m < l.freeRentMonths ? monthly : 0;
    if (!years[y]) years[y] = { year: y + 1, months: 0, ratePsf: rate, scheduledRent: 0, freeRent: 0, netRent: 0 };
    years[y].months++;
    years[y].scheduledRent += monthly;
    years[y].freeRent += free;
    years[y].netRent += monthly - free;
  }
  return years;
}

export function analyzeLease(l: LeaseInputs, commission: number, t: Thresholds) {
  const schedule = leaseSchedule(l);
  const term = Math.max(0, Math.round(l.termMonths));
  const termYears = term / 12;
  const scheduledRent = schedule.reduce((s, y) => s + y.scheduledRent, 0);
  const freeRent = schedule.reduce((s, y) => s + y.freeRent, 0);
  const netRent = scheduledRent - freeRent;
  const ti = l.tiPsf * l.squareFeet;
  const landlordOpex = l.landlordOpexPsf * l.squareFeet * termYears;
  const lc = l.includeCommissionInNer ? commission : 0;
  const concessions = freeRent + ti + l.otherLandlordCosts + lc;
  const netConsideration = netRent - ti - l.otherLandlordCosts - lc - landlordOpex;

  const avgRatePsf = div(scheduledRent, l.squareFeet * termYears);
  const nerPsf = div(netConsideration, l.squareFeet * termYears);

  // NPV-based NER: discount monthly net cash flows (TI, costs, LC at month 0), then level them.
  const r = l.discountRatePct / 100 / 12;
  let pv = -(ti + l.otherLandlordCosts + lc);
  for (let m = 0; m < term; m++) {
    const y = Math.floor(m / 12);
    const rate = l.baseRatePsf * Math.pow(1 + l.escalationPct / 100, y);
    const rent = m < l.freeRentMonths ? 0 : (rate * l.squareFeet) / 12;
    const cf = rent - (l.landlordOpexPsf * l.squareFeet) / 12;
    pv += cf / Math.pow(1 + r, m + 1);
  }
  const levelMonthly = term === 0 ? NaN : r === 0 ? pv / term : (pv * r) / (1 - Math.pow(1 + r, -term));
  const nerPvPsf = div(levelMonthly * 12, l.squareFeet);

  const nerPctOfAsking = div(nerPsf, l.baseRatePsf) * 100;
  const concessionPct = div(concessions, scheduledRent) * 100;
  const freeMonthsPerYear = div(l.freeRentMonths, termYears);
  const paybackMonths = (() => {
    // Months of rent needed to recover TI + costs + LC (after free rent).
    const upfront = ti + l.otherLandlordCosts + lc;
    if (upfront <= 0) return 0;
    let acc = 0;
    for (let m = 0; m < term; m++) {
      const y = Math.floor(m / 12);
      const rate = l.baseRatePsf * Math.pow(1 + l.escalationPct / 100, y);
      acc += m < l.freeRentMonths ? 0 : (rate * l.squareFeet) / 12 - (l.landlordOpexPsf * l.squareFeet) / 12;
      if (acc >= upfront) return m + 1;
    }
    return NaN; // never pays back within term
  })();

  const flags = {
    ner: flagMin(nerPctOfAsking, t.minNerPctOfAsking, 5),
    freeRent:
      !Number.isFinite(freeMonthsPerYear) ? ("none" as Flag)
      : freeMonthsPerYear > 1.5 ? ("bad" as Flag)
      : freeMonthsPerYear > 1 ? ("warn" as Flag)
      : ("good" as Flag),
    payback:
      paybackMonths === 0 ? ("good" as Flag)
      : !Number.isFinite(paybackMonths) ? (term > 0 ? ("bad" as Flag) : ("none" as Flag))
      : paybackMonths > term / 2 ? ("bad" as Flag)
      : paybackMonths > term / 3 ? ("warn" as Flag)
      : ("good" as Flag),
  };

  return {
    schedule, termYears, scheduledRent, freeRent, netRent, ti, landlordOpex, lc, concessions,
    netConsideration, avgRatePsf, nerPsf, nerPvPsf, nerPctOfAsking, concessionPct,
    freeMonthsPerYear, paybackMonths, flags,
  };
}

// ---------- Commission ----------

export type CommissionInputs = {
  basis: "price" | "lease_gross" | "lease_net"; // sale price, or aggregate rent (with/without free rent)
  pct: number; // % (tier 1)
  tier2Pct: number | null; // lease only: % after tier2AfterYears
  tier2AfterYears: number | null;
  coBrokePct: number; // % of gross paid to the other side's broker
  yourSplitPct: number; // % of your side that you keep after the house split
};

export const DEFAULT_COMMISSION: CommissionInputs = {
  basis: "price",
  pct: 6,
  tier2Pct: null,
  tier2AfterYears: null,
  coBrokePct: 50,
  yourSplitPct: 60,
};

export function analyzeCommission(
  c: CommissionInputs,
  ctx: { price?: number; schedule?: LeaseYear[] },
) {
  let dealValue = 0;
  let gross = 0;
  if (c.basis === "price") {
    dealValue = ctx.price ?? 0;
    gross = dealValue * (c.pct / 100);
  } else {
    for (const y of ctx.schedule ?? []) {
      const rent = c.basis === "lease_net" ? y.netRent : y.scheduledRent;
      dealValue += rent;
      const tier2 = c.tier2Pct != null && c.tier2AfterYears != null && y.year > c.tier2AfterYears;
      gross += rent * ((tier2 ? c.tier2Pct! : c.pct) / 100);
    }
  }
  const coBroke = gross * (c.coBrokePct / 100);
  const yourSide = gross - coBroke;
  const house = yourSide * (1 - c.yourSplitPct / 100);
  const yourNet = yourSide - house;
  const effectivePct = div(gross, dealValue) * 100;
  return { dealValue, gross, coBroke, yourSide, house, yourNet, effectivePct };
}

// ---------- Saved analysis shape (deals.analysis JSONB) ----------

export type SavedAnalysis = {
  investment?: Partial<InvestmentInputs>;
  lease?: Partial<LeaseInputs>;
  commission?: Partial<CommissionInputs>;
};
