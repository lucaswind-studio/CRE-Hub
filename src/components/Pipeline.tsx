import Link from "next/link";
import { loadDeals, summarize, OPEN_STAGES } from "@/lib/queries";
import { stageLabel, type DealKind } from "@/lib/constants";
import { fmtCompactMoney, fmtDate, fmtMoney, fmtNum, todayISO } from "@/lib/format";

export async function Pipeline({ kind, stage, showDead }: { kind: DealKind; stage?: string; showDead: boolean }) {
  const all = await loadDeals(kind);
  const summary = summarize(kind, all);
  const today = todayISO();
  const open = all.filter((d) => OPEN_STAGES[kind].includes(d.stage));
  const visibleStages = summary.filter((s) => showDead || s.key !== "dead");
  const list = stage ? all.filter((d) => d.stage === stage) : all.filter((d) => showDead || d.stage !== "dead");
  const base = `/deals/${kind}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="h1">{kind === "lease" ? "Leasing" : "Sales"} pipeline</h1>
        <Link href={`/deals/new?kind=${kind}`} className="btn-primary">+ New {kind} deal</Link>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Stat label="Active deals" value={String(open.length)} />
        <Stat label={kind === "lease" ? "Active aggregate rent" : "Active volume"} value={fmtCompactMoney(open.reduce((a, d) => a + (d.value ?? 0), 0))} />
        <Stat label="Active exp. comm. (gross)" value={fmtCompactMoney(open.reduce((a, d) => a + (d.commission ?? 0), 0))} accent />
      </div>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
        <Chip href={showDead ? `${base}?dead=1` : base} active={!stage}>All</Chip>
        {visibleStages.map((s) => (
          <Chip key={s.key} href={`${base}?stage=${s.key}${showDead ? "&dead=1" : ""}`} active={stage === s.key}>
            {s.label} <span className="ml-1 opacity-60">{s.count}</span>
          </Chip>
        ))}
        <Link href={showDead ? base : `${base}?dead=1`} className="chip whitespace-nowrap border border-dashed border-slate-300 px-3 py-1.5 text-slate-500">
          {showDead ? "Hide dead" : "Show dead"}
        </Link>
      </div>

      {/* Board on wide screens */}
      {!stage && (
        <div className="hidden gap-3 overflow-x-auto pb-2 xl:flex">
          {visibleStages.map((s) => (
            <div key={s.key} className="w-64 shrink-0">
              <div className="mb-2 flex items-baseline justify-between px-1">
                <span className="text-sm font-semibold">{s.label}</span>
                <span className="text-xs text-slate-500">{s.count} · {fmtCompactMoney(s.commission)}</span>
              </div>
              <div className="space-y-2">
                {all.filter((d) => d.stage === s.key).map((d) => <DealCard key={d.id} d={d} kind={kind} today={today} />)}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* List everywhere else */}
      <div className={`space-y-2 ${!stage ? "xl:hidden" : ""}`}>
        {list.length === 0 && <div className="card card-pad muted text-center">No deals here yet.</div>}
        {list.map((d) => <DealCard key={d.id} d={d} kind={kind} today={today} showStage={!stage} />)}
      </div>
    </div>
  );
}

function DealCard({ d, kind, today, showStage }: { d: Awaited<ReturnType<typeof loadDeals>>[number]; kind: DealKind; today: string; showStage?: boolean }) {
  const party = kind === "lease" ? d.tenant : d.buyer ?? d.seller;
  const overdue = d.nextDate && d.nextDate < today;
  return (
    <Link href={`/deals/${d.id}`} className="card block p-3 hover:border-brand-500">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate font-medium">{d.name ?? d.propertyAddress}</div>
          <div className="truncate text-xs text-slate-500">{[party, d.contactName].filter(Boolean).join(" · ") || d.propertyAddress}</div>
        </div>
        {showStage && <span className="chip shrink-0 bg-brand-50 text-brand-700">{stageLabel(kind, d.stage)}</span>}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-3 text-xs text-slate-600">
        {d.squareFeet && <span>{fmtNum(d.squareFeet)} SF</span>}
        {kind === "lease" && d.askingRatePsf != null && <span>{fmtMoney(d.askingRatePsf, 2)}/SF {d.leaseType ?? ""}</span>}
        {kind === "sale" && d.askingPrice != null && <span>{fmtCompactMoney(d.askingPrice)}</span>}
        {kind === "sale" && d.capRate != null && <span>{d.capRate.toFixed(2)}% cap</span>}
        {d.commission != null && <span className="font-medium text-emerald-700">{fmtMoney(d.commission)} comm.</span>}
      </div>
      {d.nextDate && (
        <div className={`mt-1 text-xs ${overdue ? "font-medium text-red-600" : "text-slate-500"}`}>Next date: {fmtDate(d.nextDate)}</div>
      )}
    </Link>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="card p-3">
      <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`mt-0.5 text-lg font-semibold sm:text-xl ${accent ? "text-emerald-700" : ""}`}>{value}</div>
    </div>
  );
}

function Chip({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link href={href} className={`chip whitespace-nowrap px-3 py-1.5 ${active ? "bg-brand-600 text-white" : "border border-slate-200 bg-white text-slate-700"}`}>
      {children}
    </Link>
  );
}
