import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { db, deals, dealDates, dealActivity, contacts, followUps } from "@/db";
import { addDaysISO, fmtDate, fmtMoney, fmtNum, fmtPct, todayISO } from "@/lib/format";
import { stagesFor, SUGGESTED_DEAL_DATES, type DealKind } from "@/lib/constants";
import { dealValue, expectedCommission } from "@/lib/deals";
import { ConfirmButton } from "@/components/ConfirmButton";
import { FollowUpRow } from "@/components/FollowUpRow";
import { addActivity, addDealDate, deleteActivity, deleteDealDate, setDealStage, toggleDealDate } from "../actions";
import { StageSelect } from "@/components/StageSelect";

export default async function DealPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const [d] = await db.select().from(deals).where(eq(deals.id, id));
  if (!d) notFound();
  const kind = d.kind as DealKind;

  const [dates, activity, open, contact] = await Promise.all([
    db.select().from(dealDates).where(eq(dealDates.dealId, id)).orderBy(asc(dealDates.date)),
    db.select().from(dealActivity).where(eq(dealActivity.dealId, id)).orderBy(desc(dealActivity.date), desc(dealActivity.id)),
    db.select().from(followUps).where(and(eq(followUps.dealId, id), isNull(followUps.doneAt))).orderBy(asc(followUps.dueDate)),
    d.contactId
      ? db.select({ id: contacts.id, name: contacts.name, phone: contacts.phone, tier: contacts.tier }).from(contacts).where(eq(contacts.id, d.contactId)).then((r) => r[0])
      : Promise.resolve(undefined),
  ]);

  const today = todayISO();
  const value = dealValue(d);
  const commission = expectedCommission(d);
  const pricePsf = d.askingPrice && d.squareFeet ? d.askingPrice / d.squareFeet : null;

  const facts: [string, string][] =
    kind === "lease"
      ? [
          ["Tenant", d.tenant ?? "—"],
          ["Landlord", d.landlord ?? "—"],
          ["Square feet", d.squareFeet ? fmtNum(d.squareFeet) : "—"],
          ["Asking rate", d.askingRatePsf != null ? `${fmtMoney(d.askingRatePsf, 2)}/SF/yr` : "—"],
          ["Lease type", d.leaseType ?? "—"],
          ["Term", d.termMonths ? `${d.termMonths} months` : "—"],
          ["Escalations", d.escalationPct != null ? `${d.escalationPct}%/yr` : "—"],
          ["Aggregate rent", fmtMoney(value)],
          ["Commission structure", d.commissionStructure ?? (d.commissionPct != null ? `${d.commissionPct}%` : "—")],
        ]
      : [
          ["Seller", d.seller ?? "—"],
          ["Buyer", d.buyer ?? "—"],
          ["Square feet", d.squareFeet ? fmtNum(d.squareFeet) : "—"],
          ["Asking price", fmtMoney(d.askingPrice)],
          ["Price / SF", pricePsf ? fmtMoney(pricePsf, 2) : "—"],
          ["NOI", fmtMoney(d.noi)],
          ["Cap rate", fmtPct(d.capRate)],
          ["Commission", d.commissionPct != null ? `${d.commissionPct}%` : "—"],
        ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href={`/deals/${kind}`} className="text-sm text-brand-600">← {kind === "lease" ? "Leasing" : "Sales"} pipeline</Link>
          <h1 className="h1 mt-1">{d.name ?? d.propertyAddress}</h1>
          {d.name && <p className="text-slate-600">{d.propertyAddress}</p>}
          {contact && (
            <p className="text-sm">
              <Link href={`/contacts/${contact.id}`} className="text-brand-600 hover:underline">{contact.name}</Link>
              {contact.phone && <a href={`tel:${contact.phone}`} className="ml-3 text-brand-600">📞 {contact.phone}</a>}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/deals/${id}/analyze`} className="btn-primary">Analyze deal</Link>
          <Link href={`/deals/${id}/edit`} className="btn-secondary">Edit</Link>
        </div>
      </div>

      <div className="card card-pad flex flex-wrap items-center gap-4">
        <form action={setDealStage.bind(null, id)} className="flex items-center gap-2">
          <span className="label mb-0">Stage</span>
          <StageSelect stages={stagesFor(kind).map((s) => ({ key: s.key, label: s.label }))} value={d.stage} />
        </form>
        <div>
          <div className="label mb-0">{kind === "lease" ? "Aggregate rent" : "Asking price"}</div>
          <div className="text-lg font-semibold">{fmtMoney(value)}</div>
        </div>
        <div>
          <div className="label mb-0">Expected commission (gross)</div>
          <div className="text-lg font-semibold text-emerald-700">{fmtMoney(commission)}</div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4">
          <section className="card card-pad">
            <h2 className="h2 mb-2">Details</h2>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
              {facts.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-slate-500">{k}</dt>
                  <dd className="text-right font-medium">{v}</dd>
                </div>
              ))}
            </dl>
            {d.notes && <p className="mt-3 whitespace-pre-wrap border-t border-slate-100 pt-3 text-sm">{d.notes}</p>}
          </section>

          <section className="card card-pad space-y-3">
            <h2 className="h2">Key dates</h2>
            <ul className="space-y-1.5 text-sm">
              {dates.map((k) => {
                const overdue = !k.done && k.date < today;
                return (
                  <li key={k.id} className="flex items-center gap-2">
                    <form action={toggleDealDate.bind(null, id, k.id, !k.done)}>
                      <button aria-label="Toggle done" className={`flex h-5 w-5 items-center justify-center rounded border text-xs ${k.done ? "border-emerald-500 bg-emerald-500 text-white" : "border-slate-300"}`}>{k.done && "✓"}</button>
                    </form>
                    <span className={`flex-1 ${k.done ? "text-slate-400 line-through" : ""}`}>{k.label}</span>
                    <span className={overdue ? "font-medium text-red-600" : "text-slate-500"}>{fmtDate(k.date)}</span>
                    <form action={deleteDealDate.bind(null, id, k.id)}>
                      <ConfirmButton message="Remove?" className="btn-ghost btn-sm text-slate-400">✕</ConfirmButton>
                    </form>
                  </li>
                );
              })}
              {dates.length === 0 && <li className="muted">No dates yet.</li>}
            </ul>
            <form action={addDealDate.bind(null, id)} className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
              <input name="label" list="date-labels" placeholder="e.g. DD expires" required className="input col-span-2" />
              <datalist id="date-labels">{SUGGESTED_DEAL_DATES[kind].map((l) => <option key={l} value={l} />)}</datalist>
              <input name="date" type="date" required className="input" />
              <button className="btn-secondary">Add date</button>
              <label className="col-span-2 flex items-center gap-2 text-xs text-slate-600">
                <input type="checkbox" name="remind" defaultChecked className="h-4 w-4" /> Add to follow-ups
              </label>
            </form>
          </section>
        </div>

        <div className="space-y-4 lg:col-span-2">
          {open.length > 0 && (
            <section className="card card-pad">
              <h2 className="h2 mb-1">Open follow-ups</h2>
              <ul className="divide-y divide-slate-100">{open.map((f) => <FollowUpRow key={f.id} f={f} today={today} />)}</ul>
            </section>
          )}

          <section className="card card-pad">
            <h2 className="h2 mb-3">Add note / activity</h2>
            <form action={addActivity.bind(null, id)} className="space-y-3">
              <textarea name="body" rows={3} required placeholder="Toured with tenant, sent LOI, counter at $11.50…" className="input" />
              <div className="grid gap-3 sm:grid-cols-3">
                <div><label className="label">Date</label><input name="date" type="date" defaultValue={today} className="input" /></div>
                <div><label className="label">Follow-up (optional)</label><input name="nextFollowUp" type="date" min={today} className="input" placeholder={addDaysISO(today, 7)} /></div>
                <div><label className="label">Follow-up note</label><input name="followUpTitle" className="input" placeholder="Check on LOI" /></div>
              </div>
              <div className="flex justify-end"><button className="btn-primary">Add</button></div>
            </form>
          </section>

          <section className="card card-pad">
            <h2 className="h2 mb-3">Activity</h2>
            <ol className="space-y-3">
              {activity.map((a) => (
                <li key={a.id} className="border-l-2 border-brand-100 pl-3">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-medium text-slate-700">{fmtDate(a.date)}</span>
                    <form action={deleteActivity.bind(null, id, a.id)}>
                      <ConfirmButton message="Delete?" className="btn-ghost btn-sm text-slate-400">✕</ConfirmButton>
                    </form>
                  </div>
                  <p className="whitespace-pre-wrap text-sm">{a.body}</p>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}
