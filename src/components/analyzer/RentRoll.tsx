"use client";

import { useState } from "react";
import {
  bayHasData,
  bayRent,
  compareFullyLeased,
  convertBayUnit,
  newBay,
  removeBay,
  summarizeBays,
  type Bay,
  type InvestmentInputs,
  type RentUnit,
  type Thresholds,
} from "@/lib/analyzer";
import { fmtMoney, fmtNum, fmtPct } from "@/lib/format";
import { Line, Num } from "./ui";

type SetInv = React.Dispatch<React.SetStateAction<InvestmentInputs>>;

const perSf = (n: number) => (Number.isFinite(n) ? `${fmtMoney(n, 2)}/SF/yr` : "—");

/** Bay-by-bay rent entry. Sits inside the two-column income grid. */
export function RentRoll({ inv, setInv }: { inv: InvestmentInputs; setInv: SetInv }) {
  const s = summarizeBays(inv.bays);
  const setBays = (fn: (bays: Bay[]) => Bay[]) => setInv((prev) => ({ ...prev, bays: fn(prev.bays) }));

  return (
    <div className="col-span-2 space-y-3">
      {inv.bays.map((b, idx) => (
        <BayCard
          key={b.id}
          bay={b}
          name={`Bay ${idx + 1}`}
          update={(fn) => setBays((bays) => bays.map((x) => (x.id === b.id ? fn(x) : x)))}
          remove={() => setBays((bays) => removeBay(bays, b.id))}
        />
      ))}
      <button type="button" className="btn-secondary w-full" onClick={() => setBays((bays) => [...bays, newBay(bays)])}>
        Add row
      </button>

      <div className="rounded-lg bg-slate-50 p-3">
        <Line label="Total SF" value={fmtNum(s.totalSf)} />
        <Line label="Occupied SF" value={`${fmtNum(s.occupiedSf)} (${fmtPct(s.occupiedPct, 1)})`} />
        <Line label="Average rent per occupied SF" value={perSf(s.avgOccupiedPsf)} />
        <Line label="Annual rent today" value={fmtMoney(s.rentToday)} strong />
      </div>

      {s.totalSf > 0 && s.totalSf !== inv.squareFeet && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <span>Bays total {fmtNum(s.totalSf)} SF. Building SF is {fmtNum(inv.squareFeet)}.</span>
          <button type="button" className="btn-secondary btn-sm" onClick={() => setInv((prev) => ({ ...prev, squareFeet: s.totalSf }))}>
            Use bay total
          </button>
        </div>
      )}

      {s.vacantCount > 0 && (
        <Num
          label="Reimbursements from vacant bays once leased"
          value={inv.vacantReimbPsf}
          onChange={(v) => setInv((prev) => ({ ...prev, vacantReimbPsf: v ?? 0 }))}
          prefix="$"
          suffix="/SF/yr"
          hint="Used in the Fully leased comparison only"
        />
      )}

      <div className="space-y-1 text-xs text-slate-500">
        <p>Enter base rent only. NNN charges go in Expense reimbursements.</p>
        <p>The vacancy % below still applies on top of bays marked vacant. Lower it if that double counts.</p>
      </div>
    </div>
  );
}

function BayCard({ bay, name, update, remove }: { bay: Bay; name: string; update: (fn: (b: Bay) => Bay) => void; remove: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const r = bayRent(bay);
  const set = (patch: Partial<Bay>) => update((b) => ({ ...b, ...patch }));

  return (
    <div role="group" aria-label={name} className="space-y-3 rounded-xl border border-slate-200 p-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{name}</h3>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="h-4 w-4" aria-label={`${name} vacant`} checked={bay.vacant} onChange={(e) => set({ vacant: e.target.checked })} />
            Vacant
          </label>
          <button type="button" className="btn-ghost btn-sm" aria-label={`Remove ${name}`} onClick={() => (bayHasData(bay) ? setConfirming(true) : remove())}>
            Remove
          </button>
        </div>
      </div>

      {confirming && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 p-2 text-sm text-red-800">
          <span>Remove {name} and its numbers?</span>
          <span className="flex gap-2">
            <button type="button" className="btn-secondary btn-sm" onClick={() => setConfirming(false)}>Keep</button>
            <button type="button" className="btn-danger btn-sm" onClick={remove}>Yes, remove</button>
          </span>
        </div>
      )}

      <Num label={`${name} SF`} value={bay.sf} onChange={(v) => set({ sf: v })} allowEmpty />
      <div className="grid grid-cols-2 items-end gap-3">
        {/* Keyed by rent type and unit so half-typed text never carries over between them. */}
        {bay.vacant ? (
          <Num key={`market-${bay.unit}`} label={`${name} market rent`} value={bay.marketRent} onChange={(v) => set({ marketRent: v })} prefix="$" allowEmpty />
        ) : (
          <Num key={`rent-${bay.unit}`} label={`${name} rent`} value={bay.rent} onChange={(v) => set({ rent: v })} prefix="$" allowEmpty />
        )}
        <label className="block min-w-0">
          <span className="label">{name} rent unit</span>
          <select className="input" value={bay.unit} onChange={(e) => update((b) => convertBayUnit(b, e.target.value as RentUnit))}>
            <option value="psf_yr">$/SF/yr</option>
            <option value="month">$/month</option>
          </select>
        </label>
        {!bay.vacant && (
          <>
            <label className="col-span-2 block min-w-0 sm:col-span-1">
              <span className="label">{name} tenant</span>
              <input className="input" value={bay.tenant} placeholder="Optional" onChange={(e) => set({ tenant: e.target.value })} />
            </label>
            <label className="col-span-2 block min-w-0 sm:col-span-1">
              <span className="label">{name} lease end</span>
              <input type="date" className="input min-w-0" value={bay.leaseEnd} onChange={(e) => set({ leaseEnd: e.target.value })} />
            </label>
          </>
        )}
      </div>

      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
        <span className="text-slate-600">{bay.vacant ? "Annual rent once leased" : "Annual rent"}</span>
        <span className="tabular-nums">
          <b>{fmtMoney(r.annual)}</b>{" "}
          <span className="text-slate-500">({bay.unit === "month" ? perSf(r.psf) : `${fmtMoney(r.monthly, 2)}/month`})</span>
        </span>
      </div>
    </div>
  );
}

/** Today vs. every vacant bay leased at market. Hidden when nothing is vacant. */
export function FullyLeasedCard({ inv, t }: { inv: InvestmentInputs; t: Thresholds }) {
  if (summarizeBays(inv.bays).vacantCount === 0) return null;
  const c = compareFullyLeased(inv, t);
  const money = (n: number) => fmtMoney(n);
  const pct = (n: number) => fmtPct(n);
  const pts = (n: number) => (Number.isFinite(n) ? `${n.toFixed(2)} pts` : "—");
  const times = (n: number) => (Number.isFinite(n) ? `${n.toFixed(2)}x` : "—");
  const rows = [
    { label: "Base rent", v: c.baseRent, fmt: money },
    { label: "NOI", v: c.noi, fmt: money },
    { label: "Cap rate", v: c.capRate, fmt: pct, fmtDiff: pts },
    { label: "DSCR", v: c.dscr, fmt: times },
    { label: "Cash-on-cash", v: c.cashOnCash, fmt: pct, fmtDiff: pts },
    { label: "Value at my market cap rate", v: c.valueAtMarketCap, fmt: money, note: t.marketCapRate ? undefined : "Set a market cap rate to see this" },
  ];
  return (
    <section className="card card-pad space-y-3">
      <h2 className="h2">Today vs. fully leased</h2>
      <table className="w-full text-xs tabular-nums sm:text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-right text-slate-500">
            <th className="py-2 pr-2 text-left font-medium"><span className="sr-only">Metric</span></th>
            <th className="py-2 pl-2 font-medium">Today</th>
            <th className="py-2 pl-2 font-medium">Fully leased</th>
            <th className="py-2 pl-2 font-medium">Difference</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ label, v, fmt, fmtDiff = fmt, note }) => (
            <tr key={label} className="border-b border-slate-100 text-right">
              <th scope="row" className="py-2 pr-2 text-left font-normal text-slate-600">
                {label}
                {note && <span className="block text-[11px] text-slate-400">{note}</span>}
              </th>
              <td className="py-2 pl-2">{fmt(v.today)}</td>
              <td className="py-2 pl-2">{fmt(v.leased)}</td>
              <td className="whitespace-nowrap py-2 pl-2 font-medium">{v.diff > 0 ? "+" : ""}{fmtDiff(v.diff)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-xs text-slate-500">
        Assumes operating expenses don&apos;t change. Doesn&apos;t include the cost or time to lease the vacant bays (downtime, free rent, TI, commissions).
      </p>
    </section>
  );
}
