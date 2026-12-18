export const TIERS = ["A", "B", "C"] as const;

export const LEASE_STAGES = [
  { key: "prospecting", label: "Prospecting" },
  { key: "touring", label: "Touring" },
  { key: "loi", label: "LOI" },
  { key: "lease_out", label: "Lease out" },
  { key: "executed", label: "Executed" },
  { key: "dead", label: "Dead" },
] as const;

export const SALE_STAGES = [
  { key: "listed", label: "Listed" },
  { key: "under_contract", label: "Under contract" },
  { key: "due_diligence", label: "Due diligence" },
  { key: "closed", label: "Closed" },
  { key: "dead", label: "Dead" },
] as const;

export type DealKind = "lease" | "sale";

export function stagesFor(kind: DealKind) {
  return kind === "lease" ? LEASE_STAGES : SALE_STAGES;
}

export function stageLabel(kind: DealKind, key: string) {
  return stagesFor(kind).find((s) => s.key === key)?.label ?? key;
}

export const LEASE_TYPES = ["NNN", "Gross", "Modified Gross"] as const;

export const SUGGESTED_DEAL_DATES: Record<DealKind, string[]> = {
  lease: ["Tour", "LOI sent", "LOI signed", "Lease out", "Lease executed", "Commencement", "Expiration"],
  sale: ["Listed", "Offer received", "Contract effective", "Deposit due", "DD expires", "Financing contingency", "Closing"],
};
