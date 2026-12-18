import {
  DEFAULT_COMMISSION,
  DEFAULT_INVESTMENT,
  DEFAULT_LEASE,
  type CommissionInputs,
  type InvestmentInputs,
  type LeaseInputs,
  type SavedAnalysis,
} from "./analyzer";

/** Analyzer starting values: saved inputs win, then the deal's own fields, then defaults. */
export function buildInitial(
  deal: {
    kind: string;
    squareFeet: number | null;
    askingPrice: number | null;
    noi: number | null;
    askingRatePsf: number | null;
    termMonths: number | null;
    escalationPct: number | null;
    commissionPct: number | null;
    analysis: unknown;
  } | null,
  commissionDefaults: { coBrokePct: number; yourSplitPct: number },
) {
  const saved = (deal?.analysis ?? {}) as SavedAnalysis;
  const investment: InvestmentInputs = {
    ...DEFAULT_INVESTMENT,
    price: deal?.askingPrice ?? 0,
    squareFeet: deal?.squareFeet ?? 0,
    noiOverride: deal?.noi ?? null,
    ...saved.investment,
  };
  const lease: LeaseInputs = {
    ...DEFAULT_LEASE,
    squareFeet: deal?.squareFeet ?? 0,
    baseRatePsf: deal?.askingRatePsf ?? 0,
    termMonths: deal?.termMonths ?? DEFAULT_LEASE.termMonths,
    escalationPct: deal?.escalationPct ?? DEFAULT_LEASE.escalationPct,
    ...saved.lease,
  };
  const commission: CommissionInputs = {
    ...DEFAULT_COMMISSION,
    ...commissionDefaults,
    basis: deal?.kind === "lease" ? "lease_gross" : "price",
    pct: deal?.commissionPct ?? (deal?.kind === "lease" ? 6 : 3),
    ...saved.commission,
  };
  return { investment, lease, commission };
}
