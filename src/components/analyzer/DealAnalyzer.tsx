"use client";

import { useMemo, useState, useTransition } from "react";
import {
  analyzeCommission,
  analyzeInvestment,
  analyzeLease,
  leaseSchedule,
  newBay,
  type CommissionInputs,
  type Flag,
  type InvestmentInputs,
  type LeaseInputs,
  type SavedAnalysis,
  type Thresholds,
} from "@/lib/analyzer";
import { fmtMoney, fmtNum, fmtPct } from "@/lib/format";
import { FullyLeasedCard, RentRoll } from "./RentRoll";
import { Line, Metric, Num } from "./ui";

type Mode = "investment" | "lease";

export type AnalyzerProps = {
  dealId?: number;
  kind?: "lease" | "sale";
  initial: { investment: InvestmentInputs; lease: LeaseInputs; commission: CommissionInputs };
  thresholds: Thresholds;
  save?: (dealId: number, analysis: SavedAnalysis, expectedCommission?: number | null) => Promise<{ ok: boolean }>;
};

const worst = (flags: Flag[]): Flag =>
  flags.includes("bad") ? "bad" : flags.includes("warn") ? "warn" : flags.includes("good") ? "good" : "none";

export function DealAnalyzer({ dealId, kind, initial, thresholds, save }: AnalyzerProps) {
  const [mode, setMode] = useState<Mode>(kind === "lease" ? "lease" : "investment");
  const [inv, setInv] = useState(initial.investment);
  const [lease, setLease] = useState(initial.lease);
  const [com, setCom] = useState(initial.commission);
  const [t, setT] = useState(thresholds);
  const [saving, startSave] = useTransition();
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [writeCommission, setWriteCommission] = useState(true);

  const upInv = (k: keyof InvestmentInputs) => (v: number | null) => setInv((s) => ({ ...s, [k]: v ?? 0 }));
  const upLease = (k: keyof LeaseInputs) => (v: number | null) => setLease((s) => ({ ...s, [k]: v ?? 0 }));
  const upCom = (k: keyof CommissionInputs) => (v: number | null) => setCom((s) => ({ ...s, [k]: v }));

  const schedule = useMemo(() => leaseSchedule(lease), [lease]);
  // Sale math always uses price; lease math uses aggregate rent.
  const effCom = useMemo<CommissionInputs>(
    () => ({ ...com, basis: mode === "investment" ? "price" : com.basis === "price" ? "lease_gross" : com.basis }),
    [com, mode],
  );
  const commission = useMemo(
    () => analyzeCommission(effCom, mode === "lease" ? { schedule } : { price: inv.price }),
    [effCom, mode, schedule, inv.price],
  );
  const a = useMemo(() => analyzeInvestment(inv, t), [inv, t]);
  const l = useMemo(() => analyzeLease(lease, commission.gross, t), [lease, commission.gross, t]);

  const verdictFlags = mode === "investment" ? Object.values(a.flags) : Object.values(l.flags);
  const verdict = worst(verdictFlags);

  function doSave() {
    if (!dealId || !save) return;
    setSavedMsg(null);
    startSave(async () => {
      await save(dealId, { investment: inv, lease, commission: com }, writeCommission ? commission.gross : null);
      setSavedMsg("Saved");
      setTimeout(() => setSavedMsg(null), 2500);
    });
  }

  const weakPoints: string[] = [];
  if (mode === "investment") {
    if (a.flags.dscr === "bad") weakPoints.push(`DSCR ${a.dscr.toFixed(2)}x is below ${t.minDscr}x: the loan as sized won't pencil for most lenders.`);
    if (a.flags.capRate === "bad" || a.flags.capRate === "warn") weakPoints.push(`Cap rate ${fmtPct(a.capRate)} is below your market cap of ${fmtPct(t.marketCapRate)}.`);
    if (a.flags.cashOnCash === "bad") weakPoints.push(`Cash-on-cash ${fmtPct(a.cashOnCash)} is under your ${t.minCashOnCash}% target.`);
    if (a.flags.cashFlow === "bad") weakPoints.push(`Negative cash flow after debt service and reserves (${fmtMoney(a.cashFlow)}/yr).`);
    if (a.flags.ltv === "bad") weakPoints.push(`LTV ${inv.ltvPct}% exceeds your ${t.maxLtv}% max.`);
    if (a.flags.debtYield === "bad") weakPoints.push(`Debt yield ${fmtPct(a.debtYield)} is under ${t.minDebtYield}%.`);
    if (a.flags.breakEven === "bad") weakPoints.push(`Break-even occupancy ${fmtPct(a.breakEvenOccupancy, 1)}: little room for a vacancy.`);
  } else {
    if (l.flags.ner !== "good" && l.flags.ner !== "none") weakPoints.push(`Net effective rent is ${fmtPct(l.nerPctOfAsking, 0)} of asking; concessions eat ${fmtPct(l.concessionPct, 1)} of the deal.`);
    if (l.flags.freeRent !== "good" && l.flags.freeRent !== "none") weakPoints.push(`${l.freeMonthsPerYear.toFixed(1)} free months per lease year is rich for the term.`);
    if (l.flags.payback === "bad") weakPoints.push(Number.isFinite(l.paybackMonths) ? `Landlord costs take ${l.paybackMonths} months of rent to recover — over half the term.` : `Landlord never recovers TI and costs within the term.`);
  }

  return (
    <div className="space-y-4">
      {/* Mode + thresholds bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
          {(["investment", "lease"] as Mode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`rounded-md px-3 py-1.5 text-sm font-medium ${mode === m ? "bg-brand-600 text-white" : "text-slate-600"}`}
            >
              {m === "investment" ? "Investment / sale" : "Lease economics"}
            </button>
          ))}
        </div>
        {dealId && save && (
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5 text-xs text-slate-600">
              <input type="checkbox" checked={writeCommission} onChange={(e) => setWriteCommission(e.target.checked)} className="h-4 w-4" />
              Set deal&apos;s expected commission (gross) to {fmtMoney(commission.gross)}
            </label>
            <button type="button" onClick={doSave} disabled={saving} className="btn-primary">
              {saving ? "Saving…" : savedMsg ?? "Save analysis"}
            </button>
          </div>
        )}
      </div>

      {/* Verdict */}
      <div className={`rounded-xl border p-4 flag-${verdict}`}>
        <div className="font-semibold">
          {verdict === "good" && "Deal pencils against your thresholds."}
          {verdict === "warn" && "Deal works, but some metrics are close to the line."}
          {verdict === "bad" && "Deal falls apart on at least one metric."}
          {verdict === "none" && "Enter numbers to see where the deal stands."}
        </div>
        {weakPoints.length > 0 && (
          <ul className="mt-1 list-disc pl-5 text-sm">
            {weakPoints.map((w) => <li key={w}>{w}</li>)}
          </ul>
        )}
      </div>

      {mode === "investment" ? (
        <InvestmentView inv={inv} up={upInv} setInv={setInv} a={a} t={t} />
      ) : (
        <LeaseView lease={lease} up={upLease} setLease={setLease} l={l} />
      )}

      <CommissionView com={effCom} up={upCom} setCom={setCom} c={commission} mode={mode} />

      <details className="card card-pad">
        <summary className="cursor-pointer text-sm font-medium">Thresholds used for flags (this session only; change defaults in Settings)</summary>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Num label="Min DSCR" value={t.minDscr} onChange={(v) => setT({ ...t, minDscr: v ?? 0 })} suffix="x" />
          <Num label="Market cap rate" value={t.marketCapRate} onChange={(v) => setT({ ...t, marketCapRate: v })} suffix="%" allowEmpty hint="Blank = no cap-rate flag" />
          <Num label="Min cash-on-cash" value={t.minCashOnCash} onChange={(v) => setT({ ...t, minCashOnCash: v ?? 0 })} suffix="%" />
          <Num label="Max LTV" value={t.maxLtv} onChange={(v) => setT({ ...t, maxLtv: v ?? 0 })} suffix="%" />
          <Num label="Min debt yield" value={t.minDebtYield} onChange={(v) => setT({ ...t, minDebtYield: v ?? 0 })} suffix="%" />
          <Num label="Min NER % of asking" value={t.minNerPctOfAsking} onChange={(v) => setT({ ...t, minNerPctOfAsking: v ?? 0 })} suffix="%" />
        </div>
      </details>
    </div>
  );
}

// ---------------- Investment ----------------

function InvestmentView({
  inv,
  up,
  setInv,
  a,
  t,
}: {
  inv: InvestmentInputs;
  up: (k: keyof InvestmentInputs) => (v: number | null) => void;
  setInv: React.Dispatch<React.SetStateAction<InvestmentInputs>>;
  a: ReturnType<typeof analyzeInvestment>;
  t: Thresholds;
}) {
  const direct = inv.noiOverride != null;
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label="NOI" value={fmtMoney(a.noi)} math={direct ? "Entered directly" : `EGI ${fmtMoney(a.egi)} − OpEx ${fmtMoney(inv.opex)}`} />
        <Metric
          label="Cap rate"
          value={fmtPct(a.capRate)}
          flag={a.flags.capRate}
          math={`NOI ÷ price ${fmtMoney(inv.price)}`}
          note={t.marketCapRate == null ? "Set a market cap rate to flag this" : `Market: ${fmtPct(t.marketCapRate)}`}
        />
        <Metric label="DSCR" value={Number.isFinite(a.dscr) ? `${a.dscr.toFixed(2)}x` : "—"} flag={a.flags.dscr} math={`NOI ÷ debt service ${fmtMoney(a.debtService)}`} note={`Min ${t.minDscr}x`} />
        <Metric label="Cash-on-cash" value={fmtPct(a.cashOnCash)} flag={a.flags.cashOnCash} math={`Cash flow ${fmtMoney(a.cashFlow)} ÷ equity ${fmtMoney(a.equity)}`} note={`Target ${t.minCashOnCash}%`} />
        <Metric label="Price / SF" value={Number.isFinite(a.pricePsf) ? fmtMoney(a.pricePsf, 2) : "—"} math={`${fmtMoney(inv.price)} ÷ ${fmtNum(inv.squareFeet)} SF`} />
        <Metric label="Debt yield" value={fmtPct(a.debtYield)} flag={a.flags.debtYield} math={`NOI ÷ loan ${fmtMoney(a.loan)}`} />
        <Metric label="Break-even occ." value={fmtPct(a.breakEvenOccupancy, 1)} flag={a.flags.breakEven} math="(OpEx + reserves + debt service) ÷ potential gross" />
        <Metric label="LTV" value={fmtPct(inv.ltvPct, 0)} flag={a.flags.ltv} note={`Max ${t.maxLtv}%`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card card-pad space-y-4">
          <h2 className="h2">Property &amp; income</h2>
          <div className="grid grid-cols-2 gap-3">
            <Num label="Price" value={inv.price} onChange={up("price")} prefix="$" />
            <Num label="Building SF" value={inv.squareFeet} onChange={up("squareFeet")} />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="h-4 w-4"
              checked={direct}
              onChange={(e) => setInv((s) => ({ ...s, noiOverride: e.target.checked ? Math.round(a.noi) || 0 : null }))}
            />
            Enter NOI directly (skip the income build-up)
          </label>
          {direct ? (
            <Num label="NOI" value={inv.noiOverride} onChange={(v) => setInv((s) => ({ ...s, noiOverride: v ?? 0 }))} prefix="$" suffix="/yr" />
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div>
                {inv.useBays ? (
                  <Num label="Base rent · From bays" value={Math.round(a.baseRent * 100) / 100} readOnly prefix="$" suffix="/yr" hint={inv.squareFeet ? `${fmtMoney(a.baseRent / inv.squareFeet, 2)}/SF of building` : undefined} />
                ) : (
                  <Num label="Base rent" value={inv.grossRent} onChange={up("grossRent")} prefix="$" suffix="/yr" hint={inv.squareFeet ? `${fmtMoney(a.baseRent / inv.squareFeet, 2)}/SF` : undefined} />
                )}
                <label className="mt-2 flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="h-4 w-4 shrink-0"
                    checked={inv.useBays}
                    onChange={(e) => {
                      const on = e.target.checked;
                      setInv((s) => ({ ...s, useBays: on, bays: on && s.bays.length === 0 ? [newBay([])] : s.bays }));
                    }}
                  />
                  Enter rent by bay
                </label>
              </div>
              <Num label="Expense reimbursements" value={inv.reimbursements} onChange={up("reimbursements")} prefix="$" suffix="/yr" hint="NNN recoveries" />
              {inv.useBays && <RentRoll inv={inv} setInv={setInv} />}
              <Num label="Other income" value={inv.otherIncome} onChange={up("otherIncome")} prefix="$" suffix="/yr" />
              <Num label="Vacancy & credit loss" value={inv.vacancyPct} onChange={up("vacancyPct")} suffix="%" />
              <Num label="Operating expenses" value={inv.opex} onChange={up("opex")} prefix="$" suffix="/yr" hint={inv.squareFeet ? `${fmtMoney(inv.opex / inv.squareFeet, 2)}/SF · taxes, ins., CAM, mgmt` : "taxes, insurance, CAM, mgmt"} />
            </div>
          )}
          <Num label="Reserves" value={inv.reservesPsf} onChange={up("reservesPsf")} prefix="$" suffix="/SF/yr" hint={`${fmtMoney(a.reserves)}/yr, below NOI`} />

          {!direct && (
            <div className="rounded-lg bg-slate-50 p-3">
              <Line label="Base rent" value={fmtMoney(a.baseRent)} />
              <Line op="+" label="Reimbursements" value={fmtMoney(inv.reimbursements)} />
              <Line op="+" label="Other income" value={fmtMoney(inv.otherIncome)} />
              <Line op="=" label="Potential gross income" value={fmtMoney(a.potentialGross)} strong />
              <Line op="−" label={`Vacancy (${inv.vacancyPct}%)`} value={fmtMoney(a.vacancyLoss)} />
              <Line op="=" label="Effective gross income" value={fmtMoney(a.egi)} strong />
              <Line op="−" label={`Operating expenses (${fmtPct(a.expenseRatio, 0)} of EGI)`} value={fmtMoney(inv.opex)} />
              <Line op="=" label="Net operating income" value={fmtMoney(a.noi)} strong />
            </div>
          )}
        </section>

        <section className="card card-pad space-y-4">
          <h2 className="h2">Financing &amp; cash flow</h2>
          <div className="grid grid-cols-2 gap-3">
            <Num label="LTV" value={inv.ltvPct} onChange={up("ltvPct")} suffix="%" />
            <Num label="Interest rate" value={inv.interestRatePct} onChange={up("interestRatePct")} suffix="%" />
            <Num label="Amortization" value={inv.amortYears} onChange={up("amortYears")} suffix="yrs" hint="0 = interest-only" />
            <Num label="Closing costs" value={inv.closingCostsPct} onChange={up("closingCostsPct")} suffix="% of price" />
            <Num label="Upfront capex" value={inv.upfrontCapex} onChange={up("upfrontCapex")} prefix="$" />
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <Line label="NOI" value={fmtMoney(a.noi)} />
            <Line op="−" label="Reserves" value={fmtMoney(a.reserves)} />
            <Line op="−" label={`Debt service (${fmtMoney(a.loan)} loan)`} value={fmtMoney(a.debtService)} />
            <Line op="=" label="Pre-tax cash flow" value={fmtMoney(a.cashFlow)} strong />
            <div className="h-2" />
            <Line label="Down payment" value={fmtMoney(inv.price - a.loan)} />
            <Line op="+" label="Closing costs" value={fmtMoney(a.closingCosts)} />
            <Line op="+" label="Upfront capex" value={fmtMoney(inv.upfrontCapex)} />
            <Line op="=" label="Total cash invested" value={fmtMoney(a.equity)} strong />
          </div>
        </section>
      </div>

      {!direct && inv.useBays && <FullyLeasedCard inv={inv} t={t} />}

      <section className="card card-pad space-y-3">
        <h2 className="h2">Where the deal breaks</h2>
        <p className="muted">Highest price that still meets each threshold, holding everything else constant.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <Breakpoint label={`Cap rate = market (${t.marketCapRate ?? "—"}%)`} max={a.maxPriceAtMarketCap} price={inv.price} />
          <Breakpoint label={`DSCR = ${t.minDscr}x at ${inv.ltvPct}% LTV`} max={a.maxPriceForDscr} price={inv.price} />
          <Breakpoint label={`Cash-on-cash = ${t.minCashOnCash}%`} max={a.maxPriceForCoc} price={inv.price} />
        </div>
        <div className="grid gap-3 text-sm sm:grid-cols-2">
          <div className="rounded-lg bg-slate-50 p-3">
            <b>NOI cushion:</b>{" "}
            {Number.isFinite(a.noiCushionPct)
              ? a.noiCushionPct >= 0
                ? `NOI can fall ${fmtPct(a.noiCushionPct, 1)} (${fmtMoney((a.noi * a.noiCushionPct) / 100)}) before DSCR drops below ${t.minDscr}x.`
                : `NOI is already ${fmtPct(-a.noiCushionPct, 1)} short of supporting this loan at ${t.minDscr}x.`
              : "Add financing to see this."}
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <b>Max loan at {t.minDscr}x DSCR:</b> {fmtMoney(a.maxLoanForDscr)}{" "}
            {Number.isFinite(a.maxLoanForDscr) && inv.price > 0 && <span className="text-slate-500">({fmtPct((a.maxLoanForDscr / inv.price) * 100, 0)} of price)</span>}
          </div>
        </div>
        <Sensitivity inv={inv} t={t} />
      </section>
    </>
  );
}

function Breakpoint({ label, max, price }: { label: string; max: number; price: number }) {
  const ok = Number.isFinite(max);
  const head = ok && price > 0 ? ((max - price) / price) * 100 : NaN;
  const flag: Flag = !ok || !Number.isFinite(head) ? "none" : head < 0 ? "bad" : head < 5 ? "warn" : "good";
  return (
    <div className={`rounded-xl border p-3 flag-${flag}`}>
      <div className="text-[11px] font-medium uppercase tracking-wide opacity-70">{label}</div>
      <div className="text-lg font-semibold tabular-nums">{ok ? fmtMoney(max) : "—"}</div>
      {Number.isFinite(head) && (
        <div className="text-xs">{head >= 0 ? `${fmtPct(head, 1)} headroom over price` : `Price is ${fmtPct(-head, 1)} too high`}</div>
      )}
    </div>
  );
}

function Sensitivity({ inv, t }: { inv: InvestmentInputs; t: Thresholds }) {
  const prices = [-10, -5, 0, 5, 10];
  const rates = [-1, -0.5, 0, 0.5, 1];
  const [metric, setMetric] = useState<"dscr" | "coc">("dscr");
  if (!inv.price) return null;
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Sensitivity: price vs. interest rate</h3>
        <select className="input w-auto py-1 text-xs sm:text-xs" value={metric} onChange={(e) => setMetric(e.target.value as "dscr" | "coc")}>
          <option value="dscr">DSCR</option>
          <option value="coc">Cash-on-cash</option>
        </select>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[480px] text-center text-xs tabular-nums">
          <thead>
            <tr>
              <th className="p-1.5 text-left font-medium text-slate-500">Price \ Rate</th>
              {rates.map((r) => <th key={r} className="p-1.5 font-medium text-slate-500">{(inv.interestRatePct + r).toFixed(2)}%</th>)}
            </tr>
          </thead>
          <tbody>
            {prices.map((p) => {
              const price = inv.price * (1 + p / 100);
              return (
                <tr key={p}>
                  <td className="p-1.5 text-left font-medium">{fmtMoney(price)} <span className="text-slate-400">{p > 0 ? `+${p}` : p}%</span></td>
                  {rates.map((r) => {
                    const res = analyzeInvestment({ ...inv, price, interestRatePct: inv.interestRatePct + r }, t);
                    const f = metric === "dscr" ? res.flags.dscr : res.flags.cashOnCash;
                    const v = metric === "dscr" ? (Number.isFinite(res.dscr) ? `${res.dscr.toFixed(2)}x` : "—") : fmtPct(res.cashOnCash, 1);
                    return (
                      <td key={r} className={`border p-1.5 flag-${f} ${p === 0 && r === 0 ? "font-bold ring-2 ring-inset ring-brand-500" : ""}`}>{v}</td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ---------------- Lease ----------------

function LeaseView({
  lease,
  up,
  setLease,
  l,
}: {
  lease: LeaseInputs;
  up: (k: keyof LeaseInputs) => (v: number | null) => void;
  setLease: React.Dispatch<React.SetStateAction<LeaseInputs>>;
  l: ReturnType<typeof analyzeLease>;
}) {
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label="Net effective rent" value={Number.isFinite(l.nerPsf) ? `${fmtMoney(l.nerPsf, 2)}/SF` : "—"} flag={l.flags.ner} math="Net consideration ÷ SF ÷ years" note={Number.isFinite(l.nerPctOfAsking) ? `${fmtPct(l.nerPctOfAsking, 0)} of year-1 asking` : undefined} />
        <Metric label="NER (discounted)" value={Number.isFinite(l.nerPvPsf) ? `${fmtMoney(l.nerPvPsf, 2)}/SF` : "—"} math={`Level payment with same PV at ${lease.discountRatePct}%`} />
        <Metric label="Avg. rent" value={Number.isFinite(l.avgRatePsf) ? `${fmtMoney(l.avgRatePsf, 2)}/SF` : "—"} math="Scheduled rent over term, before concessions" />
        <Metric label="Landlord payback" value={l.paybackMonths === 0 ? "None needed" : Number.isFinite(l.paybackMonths) ? `${l.paybackMonths} mo` : "Never"} flag={l.flags.payback} math="Months of rent to recover TI + costs + LC" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card card-pad space-y-4">
          <h2 className="h2">Lease terms</h2>
          <div className="grid grid-cols-2 gap-3">
            <Num label="Square feet" value={lease.squareFeet} onChange={up("squareFeet")} />
            <Num label="Year-1 rate" value={lease.baseRatePsf} onChange={up("baseRatePsf")} prefix="$" suffix="/SF/yr" />
            <Num label="Term" value={lease.termMonths} onChange={up("termMonths")} suffix="months" />
            <Num label="Annual escalation" value={lease.escalationPct} onChange={up("escalationPct")} suffix="%" />
            <Num label="Free rent" value={lease.freeRentMonths} onChange={up("freeRentMonths")} suffix="months" hint={Number.isFinite(l.freeMonthsPerYear) ? `${l.freeMonthsPerYear.toFixed(2)} mo per lease year` : undefined} />
            <Num label="TI allowance" value={lease.tiPsf} onChange={up("tiPsf")} prefix="$" suffix="/SF" hint={`${fmtMoney(l.ti)} total`} />
            <Num label="Other landlord costs" value={lease.otherLandlordCosts} onChange={up("otherLandlordCosts")} prefix="$" hint="Legal, landlord work, etc." />
            <Num label="Landlord-paid opex" value={lease.landlordOpexPsf} onChange={up("landlordOpexPsf")} prefix="$" suffix="/SF/yr" hint="Gross / MG only; 0 for NNN" />
            <Num label="Discount rate" value={lease.discountRatePct} onChange={up("discountRatePct")} suffix="%" />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="h-4 w-4" checked={lease.includeCommissionInNer} onChange={(e) => setLease((s) => ({ ...s, includeCommissionInNer: e.target.checked }))} />
            Deduct leasing commission (gross) from landlord&apos;s net
          </label>
        </section>

        <section className="card card-pad space-y-3">
          <h2 className="h2">The math</h2>
          <div className="rounded-lg bg-slate-50 p-3">
            <Line label="Scheduled base rent (with escalations)" value={fmtMoney(l.scheduledRent)} />
            <Line op="−" label={`Free rent (${lease.freeRentMonths} mo)`} value={fmtMoney(l.freeRent)} />
            <Line op="−" label="TI allowance" value={fmtMoney(l.ti)} />
            <Line op="−" label="Other landlord costs" value={fmtMoney(lease.otherLandlordCosts)} />
            {lease.includeCommissionInNer && <Line op="−" label="Leasing commission" value={fmtMoney(l.lc)} />}
            {lease.landlordOpexPsf > 0 && <Line op="−" label="Landlord-paid opex" value={fmtMoney(l.landlordOpex)} />}
            <Line op="=" label="Net consideration to landlord" value={fmtMoney(l.netConsideration)} strong />
            <Line op="÷" label={`${fmtNum(lease.squareFeet)} SF × ${l.termYears.toFixed(2)} yrs`} value={Number.isFinite(l.nerPsf) ? `${fmtMoney(l.nerPsf, 2)}/SF/yr` : "—"} strong />
          </div>
          <p className="text-xs text-slate-500">Concessions total {fmtMoney(l.concessions)} ({fmtPct(l.concessionPct, 1)} of scheduled rent).</p>
        </section>
      </div>

      {l.schedule.length > 0 && (
        <section className="card card-pad">
          <h2 className="h2 mb-2">Rent schedule</h2>
          <div className="overflow-x-auto">
            <table className="table tabular-nums">
              <thead>
                <tr><th>Year</th><th className="text-right">$/SF</th><th className="text-right">Monthly</th><th className="text-right">Scheduled</th><th className="text-right">Free rent</th><th className="text-right">Net rent</th></tr>
              </thead>
              <tbody>
                {l.schedule.map((y) => (
                  <tr key={y.year}>
                    <td>{y.year}{y.months < 12 ? ` (${y.months} mo)` : ""}</td>
                    <td className="text-right">{fmtMoney(y.ratePsf, 2)}</td>
                    <td className="text-right">{fmtMoney((y.ratePsf * lease.squareFeet) / 12)}</td>
                    <td className="text-right">{fmtMoney(y.scheduledRent)}</td>
                    <td className="text-right text-red-600">{y.freeRent ? `−${fmtMoney(y.freeRent)}` : ""}</td>
                    <td className="text-right font-medium">{fmtMoney(y.netRent)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}

// ---------------- Commission ----------------

function CommissionView({
  com,
  up,
  setCom,
  c,
  mode,
}: {
  com: CommissionInputs;
  up: (k: keyof CommissionInputs) => (v: number | null) => void;
  setCom: React.Dispatch<React.SetStateAction<CommissionInputs>>;
  c: ReturnType<typeof analyzeCommission>;
  mode: Mode;
}) {
  const basis = com.basis;
  return (
    <section className="card card-pad space-y-4">
      <h2 className="h2">Commission</h2>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="grid grid-cols-2 gap-3">
          {mode === "lease" && (
            <label className="col-span-2 block">
              <span className="label">Commission basis</span>
              <select className="input" value={basis} onChange={(e) => setCom((s) => ({ ...s, basis: e.target.value as CommissionInputs["basis"] }))}>
                <option value="lease_gross">Aggregate base rent (incl. free-rent months)</option>
                <option value="lease_net">Aggregate rent actually paid (excl. free rent)</option>
              </select>
            </label>
          )}
          <Num label={mode === "lease" && com.tier2Pct != null ? "Commission (tier 1)" : "Commission"} value={com.pct} onChange={up("pct")} suffix="%" />
          {mode === "lease" && (
            <>
              <Num label="Tier 2 % (optional)" value={com.tier2Pct} onChange={up("tier2Pct")} suffix="%" allowEmpty hint="e.g. 3% after year 5" />
              <Num label="Tier 2 starts after" value={com.tier2AfterYears} onChange={up("tier2AfterYears")} suffix="years" allowEmpty />
            </>
          )}
          <Num label="Co-broke share" value={com.coBrokePct} onChange={up("coBrokePct")} suffix="%" hint="Paid to the other side; 0 if you have both sides" />
          <Num label="Your split" value={com.yourSplitPct} onChange={up("yourSplitPct")} suffix="%" hint="Your share after the house" />
        </div>
        <div className="rounded-lg bg-slate-50 p-3">
          <Line label={mode === "lease" ? "Aggregate rent (basis)" : "Sale price (basis)"} value={fmtMoney(c.dealValue)} />
          <Line op="×" label={`Commission (${fmtPct(c.effectivePct, 2)} effective)`} value={fmtMoney(c.gross)} />
          <Line op="=" label="Gross commission" value={fmtMoney(c.gross)} strong />
          <Line op="−" label={`Co-broke (${com.coBrokePct}%)`} value={fmtMoney(c.coBroke)} />
          <Line op="=" label="Your side" value={fmtMoney(c.yourSide)} strong />
          <Line op="−" label={`House (${100 - com.yourSplitPct}%)`} value={fmtMoney(c.house)} />
          <Line op="=" label="Your net" value={fmtMoney(c.yourNet)} strong />
        </div>
      </div>
    </section>
  );
}

