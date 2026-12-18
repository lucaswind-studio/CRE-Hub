import { leaseSchedule } from "./analyzer";

type DealLike = {
  kind: string;
  squareFeet: number | null;
  askingRatePsf: number | null;
  termMonths: number | null;
  escalationPct: number | null;
  askingPrice: number | null;
  commissionPct: number | null;
  expectedCommission: number | null;
};

/** Lease: aggregate base rent over the term (with escalations). Sale: asking price. */
export function dealValue(d: DealLike): number | null {
  if (d.kind === "sale") return d.askingPrice ?? null;
  if (!d.squareFeet || !d.askingRatePsf || !d.termMonths) return null;
  return leaseSchedule({
    squareFeet: d.squareFeet,
    baseRatePsf: d.askingRatePsf,
    termMonths: d.termMonths,
    escalationPct: d.escalationPct ?? 0,
    freeRentMonths: 0,
    tiPsf: 0,
    otherLandlordCosts: 0,
    landlordOpexPsf: 0,
    discountRatePct: 0,
    includeCommissionInNer: false,
  }).reduce((s, y) => s + y.scheduledRent, 0);
}

/** Expected commission: the stored value, else commission % × deal value. */
export function expectedCommission(d: DealLike): number | null {
  if (d.expectedCommission != null) return d.expectedCommission;
  const v = dealValue(d);
  if (v == null || d.commissionPct == null) return null;
  return v * (d.commissionPct / 100);
}
