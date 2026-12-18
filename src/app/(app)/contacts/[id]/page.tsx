import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { db, contacts, contactProperties, conversations, deals, followUps } from "@/db";
import { fmtDate, fmtNum, todayISO, addDaysISO } from "@/lib/format";
import { stageLabel, type DealKind } from "@/lib/constants";
import { ConfirmButton } from "@/components/ConfirmButton";
import { FollowUpRow } from "@/components/FollowUpRow";
import { addProperty, deleteConversation, deleteProperty, logConversation } from "../actions";

const mapsUrl = (addr: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addr)}`;

export default async function ContactPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const [c] = await db.select().from(contacts).where(eq(contacts.id, id));
  if (!c) notFound();

  const [props, convs, open, linkedDeals] = await Promise.all([
    db.select().from(contactProperties).where(eq(contactProperties.contactId, id)).orderBy(asc(contactProperties.id)),
    db.select().from(conversations).where(eq(conversations.contactId, id)).orderBy(desc(conversations.date), desc(conversations.id)),
    db.select().from(followUps).where(and(eq(followUps.contactId, id), isNull(followUps.doneAt))).orderBy(asc(followUps.dueDate)),
    db.select({ id: deals.id, kind: deals.kind, stage: deals.stage, propertyAddress: deals.propertyAddress, name: deals.name })
      .from(deals).where(eq(deals.contactId, id)).orderBy(desc(deals.updatedAt)),
  ]);

  const today = todayISO();
  const mailing = [c.mailingAddress, [c.mailingCity, c.mailingState].filter(Boolean).join(", "), c.mailingZip].filter(Boolean).join(" ");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/contacts" className="text-sm text-brand-600">← Contacts</Link>
          <h1 className="h1 mt-1 flex items-center gap-2">
            {c.name}
            {c.tier && <span className={`tier-${c.tier}`}>Tier {c.tier}</span>}
          </h1>
          {c.company && c.company !== c.name && <p className="text-slate-600">{c.company}</p>}
          {c.source && <p className="muted">Source: {c.source}</p>}
        </div>
        <div className="flex gap-2">
          <Link href={`/deals/new?kind=lease&contactId=${id}`} className="btn-secondary">+ Deal</Link>
          <Link href={`/contacts/${id}/edit`} className="btn-secondary">Edit</Link>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-1">
          <section className="card card-pad space-y-3 text-sm">
            <h2 className="h2">Contact info</h2>
            {c.phone && <a href={`tel:${c.phone}`} className="btn-secondary w-full justify-start">📞 {c.phone}</a>}
            {c.phone2 && <a href={`tel:${c.phone2}`} className="btn-secondary w-full justify-start">📞 {c.phone2}</a>}
            {c.email && <a href={`mailto:${c.email}`} className="btn-secondary w-full justify-start break-all">✉️ {c.email}</a>}
            {mailing && (
              <div>
                <div className="label">Mailing address</div>
                <a href={mapsUrl(mailing)} target="_blank" rel="noreferrer" className="text-brand-700 underline-offset-2 hover:underline">{mailing}</a>
              </div>
            )}
            {!c.phone && !c.email && !mailing && <p className="muted">No contact details yet.</p>}
            {c.notes && (
              <div>
                <div className="label">Notes</div>
                <p className="whitespace-pre-wrap">{c.notes}</p>
              </div>
            )}
          </section>

          <section className="card card-pad space-y-3">
            <h2 className="h2">Properties ({props.length})</h2>
            <ul className="space-y-2 text-sm">
              {props.map((p) => (
                <li key={p.id} className="rounded-lg border border-slate-100 p-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <a href={mapsUrl([p.address, p.city, p.state ?? "FL"].filter(Boolean).join(", "))} target="_blank" rel="noreferrer" className="font-medium text-brand-700 hover:underline">
                      {p.address}{p.city ? `, ${p.city}` : ""}
                    </a>
                    <form action={deleteProperty.bind(null, id, p.id)}>
                      <ConfirmButton message="Remove?" className="btn-ghost btn-sm text-slate-400">✕</ConfirmButton>
                    </form>
                  </div>
                  <div className="text-slate-500">
                    {[p.propertyType, p.buildingSf ? `${fmtNum(p.buildingSf)} SF` : null, p.landAcres ? `${p.landAcres} ac` : null, p.parcelId ? `Parcel ${p.parcelId}` : null]
                      .filter(Boolean).join(" · ")}
                  </div>
                  {p.notes && <div className="text-slate-600">{p.notes}</div>}
                </li>
              ))}
            </ul>
            <details className="text-sm">
              <summary className="cursor-pointer font-medium text-brand-600">+ Add property</summary>
              <form action={addProperty.bind(null, id)} className="mt-3 grid grid-cols-2 gap-2">
                <input name="address" placeholder="Address" required className="input col-span-2" />
                <input name="city" placeholder="City" className="input" />
                <input name="zip" placeholder="ZIP" className="input" />
                <input name="propertyType" placeholder="Type (flex, small-bay…)" className="input" />
                <input name="buildingSf" placeholder="Building SF" inputMode="numeric" className="input" />
                <input name="parcelId" placeholder="Parcel ID" className="input" />
                <input name="landAcres" placeholder="Acres" inputMode="decimal" className="input" />
                <button className="btn-primary col-span-2">Add property</button>
              </form>
            </details>
          </section>

          {linkedDeals.length > 0 && (
            <section className="card card-pad space-y-2">
              <h2 className="h2">Deals</h2>
              {linkedDeals.map((d) => (
                <Link key={d.id} href={`/deals/${d.id}`} className="block rounded-lg border border-slate-100 p-2.5 text-sm hover:bg-slate-50">
                  <div className="font-medium">{d.name ?? d.propertyAddress}</div>
                  <div className="text-slate-500">{d.kind === "lease" ? "Lease" : "Sale"} · {stageLabel(d.kind as DealKind, d.stage)}</div>
                </Link>
              ))}
            </section>
          )}
        </div>

        <div className="space-y-4 lg:col-span-2">
          {open.length > 0 && (
            <section className="card card-pad space-y-2">
              <h2 className="h2">Open follow-ups</h2>
              <ul className="divide-y divide-slate-100">
                {open.map((f) => <FollowUpRow key={f.id} f={f} today={today} />)}
              </ul>
            </section>
          )}

          <section className="card card-pad">
            <h2 className="h2 mb-3">Log a conversation</h2>
            <form action={logConversation.bind(null, id)} className="space-y-3">
              <textarea name="summary" rows={3} required placeholder="What did you talk about?" className="input" />
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="label" htmlFor="date">Date</label>
                  <input id="date" name="date" type="date" defaultValue={today} className="input" />
                </div>
                <div>
                  <label className="label" htmlFor="nextFollowUp">Next follow-up</label>
                  <input id="nextFollowUp" name="nextFollowUp" type="date" defaultValue={addDaysISO(today, 30)} className="input" />
                </div>
                <div>
                  <label className="label" htmlFor="followUpTitle">Follow-up note</label>
                  <input id="followUpTitle" name="followUpTitle" placeholder={`Follow up with ${c.name}`} className="input" />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-sm text-slate-600">
                  <input type="checkbox" name="closeOpen" defaultChecked={open.length > 0} className="h-4 w-4" />
                  Mark this contact&apos;s open follow-ups done
                </label>
                <button className="btn-primary">Save conversation</button>
              </div>
              <p className="text-xs text-slate-400">Clear the follow-up date if you don&apos;t want a reminder.</p>
            </form>
          </section>

          <section className="card card-pad">
            <h2 className="h2 mb-3">History ({convs.length})</h2>
            {convs.length === 0 ? (
              <p className="muted">No conversations logged yet.</p>
            ) : (
              <ol className="space-y-4">
                {convs.map((cv) => (
                  <li key={cv.id} className="border-l-2 border-brand-100 pl-3">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="font-medium text-slate-700">{fmtDate(cv.date)}</span>
                      <div className="flex items-center gap-2">
                        {cv.nextFollowUp && <span>Follow-up {fmtDate(cv.nextFollowUp)}</span>}
                        <form action={deleteConversation.bind(null, id, cv.id)}>
                          <ConfirmButton message="Delete entry?" className="btn-ghost btn-sm text-slate-400">✕</ConfirmButton>
                        </form>
                      </div>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-sm">{cv.summary}</p>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
