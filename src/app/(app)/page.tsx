import Link from "next/link";
import { and, asc, eq, lte, sql } from "drizzle-orm";
import { db, dealDates, deals, contacts } from "@/db";
import { loadDeals, loadFollowUps, summarize, OPEN_STAGES } from "@/lib/queries";
import { addDaysISO, fmtCompactMoney, fmtDate, fmtMoney, todayISO, APP_TZ } from "@/lib/format";
import { FollowUpRow } from "@/components/FollowUpRow";
import { QuickAdd } from "@/components/QuickAdd";
import { TodayRow } from "@/components/training/TodayRow";
import { loadDaily } from "@/lib/training-data";
import type { DealKind } from "@/lib/constants";

export const metadata = { title: "Dashboard" };

export default async function Dashboard() {
  const today = todayISO();
  const horizon = addDaysISO(today, 14);
  const [follow, lease, sale, keyDates, [{ contactCount }], training] = await Promise.all([
    loadFollowUps({ until: horizon, limit: 200 }),
    loadDeals("lease"),
    loadDeals("sale"),
    db
      .select({ id: dealDates.id, label: dealDates.label, date: dealDates.date, dealId: deals.id, name: deals.name, addr: deals.propertyAddress, kind: deals.kind })
      .from(dealDates)
      .innerJoin(deals, eq(deals.id, dealDates.dealId))
      .where(and(eq(dealDates.done, false), lte(dealDates.date, addDaysISO(today, 30))))
      .orderBy(asc(dealDates.date))
      .limit(15),
    db.select({ contactCount: sql<number>`count(*)::int` }).from(contacts),
    loadDaily({ addMissing: false }),
  ]);

  const overdue = follow.filter((f) => f.dueDate < today);
  const dueToday = follow.filter((f) => f.dueDate === today);
  const shown = follow.slice(0, 12);
  const dateLabel = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: APP_TZ });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="muted">{dateLabel}</p>
          <h1 className="h1">Dashboard</h1>
        </div>
        <div className="hidden lg:block"><QuickAdd /></div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile href="/follow-ups?view=overdue" label="Overdue" value={overdue.length} tone={overdue.length ? "text-red-600" : ""} />
        <Tile href="/follow-ups" label="Due today" value={dueToday.length} tone={dueToday.length ? "text-amber-600" : ""} />
        <Tile href="/deals/lease" label="Active lease deals" value={lease.filter((d) => OPEN_STAGES.lease.includes(d.stage)).length} />
        <Tile href="/deals/sale" label="Active sale deals" value={sale.filter((d) => OPEN_STAGES.sale.includes(d.stage)).length} />
      </div>

      <TodayRow daily={training} />

      <div className="grid gap-4 lg:grid-cols-5">
        <section className="card card-pad lg:col-span-3">
          <div className="flex items-center justify-between">
            <h2 className="h2">Follow-ups: overdue &amp; next 14 days</h2>
            <Link href="/follow-ups" className="text-sm text-brand-600">All →</Link>
          </div>
          {shown.length === 0 ? (
            <p className="muted mt-3">
              Nothing due. {contactCount === 0 ? <Link href="/contacts/import" className="text-brand-600">Import your owner list</Link> : <Link href="/contacts?tier=A&sort=followup" className="text-brand-600">Work your A-tier owners</Link>}
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {shown.map((f) => <FollowUpRow key={f.id} f={f} today={today} showLinks />)}
            </ul>
          )}
          {follow.length > shown.length && <Link href="/follow-ups" className="mt-2 block text-sm text-brand-600">+{follow.length - shown.length} more</Link>}
        </section>

        <section className="card card-pad lg:col-span-2">
          <h2 className="h2">Deal dates: next 30 days</h2>
          {keyDates.length === 0 ? (
            <p className="muted mt-3">No upcoming deal dates.</p>
          ) : (
            <ul className="mt-2 divide-y divide-slate-100 text-sm">
              {keyDates.map((k) => (
                <li key={k.id} className="flex items-center justify-between gap-2 py-2">
                  <Link href={`/deals/${k.dealId}`} className="min-w-0">
                    <div className="font-medium">{k.label}</div>
                    <div className="truncate text-xs text-slate-500">{k.kind === "lease" ? "Lease" : "Sale"} · {k.name ?? k.addr}</div>
                  </Link>
                  <span className={`shrink-0 text-xs ${k.date < today ? "font-medium text-red-600" : "text-slate-500"}`}>{fmtDate(k.date)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <PipelineSummary kind="lease" deals={lease} />
        <PipelineSummary kind="sale" deals={sale} />
      </div>
    </div>
  );
}

function Tile({ href, label, value, tone = "" }: { href: string; label: string; value: number; tone?: string }) {
  return (
    <Link href={href} className="card p-3 hover:border-brand-500">
      <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`text-2xl font-semibold ${tone}`}>{value}</div>
    </Link>
  );
}

function PipelineSummary({ kind, deals: list }: { kind: DealKind; deals: Awaited<ReturnType<typeof loadDeals>> }) {
  const rows = summarize(kind, list);
  const open = rows.filter((r) => OPEN_STAGES[kind].includes(r.key));
  const totals = {
    count: open.reduce((a, r) => a + r.count, 0),
    value: open.reduce((a, r) => a + r.value, 0),
    commission: open.reduce((a, r) => a + r.commission, 0),
  };
  return (
    <section className="card card-pad">
      <div className="flex items-center justify-between">
        <h2 className="h2">{kind === "lease" ? "Leasing" : "Sales"} pipeline</h2>
        <Link href={`/deals/${kind}`} className="text-sm text-brand-600">Open →</Link>
      </div>
      <table className="table mt-2 tabular-nums">
        <thead>
          <tr>
            <th>Stage</th>
            <th className="text-right">#</th>
            <th className="text-right">{kind === "lease" ? "Agg. rent" : "Volume"}</th>
            <th className="text-right">Exp. comm. (gross)</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className={r.key === "dead" ? "text-slate-400" : ""}>
              <td><Link href={`/deals/${kind}?stage=${r.key}`} className="hover:underline">{r.label}</Link></td>
              <td className="text-right">{r.count}</td>
              <td className="text-right">{r.count ? fmtCompactMoney(r.value) : "—"}</td>
              <td className="text-right">{r.count ? fmtMoney(r.commission) : "—"}</td>
            </tr>
          ))}
          <tr className="font-semibold">
            <td>Active total</td>
            <td className="text-right">{totals.count}</td>
            <td className="text-right">{fmtCompactMoney(totals.value)}</td>
            <td className="text-right text-emerald-700">{fmtMoney(totals.commission)}</td>
          </tr>
        </tbody>
      </table>
    </section>
  );
}
