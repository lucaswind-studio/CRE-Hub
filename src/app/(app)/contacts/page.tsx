import Link from "next/link";
import { and, asc, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { db, contacts, contactProperties, followUps } from "@/db";
import { fmtDate, todayISO } from "@/lib/format";

export const metadata = { title: "Contacts" };

const PAGE = 50;

export default async function ContactsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; tier?: string; source?: string; sort?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const q = sp.q?.trim() ?? "";
  const page = Math.max(1, Number(sp.page) || 1);
  const sort = sp.sort ?? "name";

  const where: SQL[] = [];
  if (q) {
    const like = `%${q}%`;
    where.push(
      or(
        ilike(contacts.name, like),
        ilike(contacts.company, like),
        ilike(contacts.email, like),
        ilike(contacts.phone, like),
        ilike(contacts.mailingAddress, like),
        ilike(contacts.mailingCity, like),
        sql`exists (select 1 from ${contactProperties} p where p.contact_id = ${contacts.id}
             and (p.address ilike ${like} or p.city ilike ${like} or p.parcel_id ilike ${like}))`,
      )!,
    );
  }
  if (sp.tier === "none") where.push(sql`${contacts.tier} is null`);
  else if (sp.tier) where.push(eq(contacts.tier, sp.tier));
  if (sp.source) where.push(eq(contacts.source, sp.source));
  const whereSql = where.length ? and(...where) : undefined;

  const nextFollowUp = sql<string | null>`(select min(f.due_date)::text from ${followUps} f
    where f.contact_id = ${contacts.id} and f.done_at is null)`;
  const firstProperty = sql<string | null>`(select p.address from ${contactProperties} p
    where p.contact_id = ${contacts.id} order by p.id limit 1)`;
  const propertyCount = sql<number>`(select count(*)::int from ${contactProperties} p where p.contact_id = ${contacts.id})`;

  const orderBy =
    sort === "tier" ? [sql`${contacts.tier} asc nulls last`, asc(contacts.name)]
    : sort === "followup" ? [sql`${nextFollowUp} asc nulls last`, asc(contacts.name)]
    : sort === "recent" ? [desc(contacts.updatedAt)]
    : [asc(contacts.name)];

  const [rows, [{ total }], sources] = await Promise.all([
    db
      .select({
        id: contacts.id,
        name: contacts.name,
        company: contacts.company,
        phone: contacts.phone,
        tier: contacts.tier,
        mailingCity: contacts.mailingCity,
        nextFollowUp,
        firstProperty,
        propertyCount,
      })
      .from(contacts)
      .where(whereSql)
      .orderBy(...orderBy)
      .limit(PAGE)
      .offset((page - 1) * PAGE),
    db.select({ total: sql<number>`count(*)::int` }).from(contacts).where(whereSql),
    db.selectDistinct({ source: contacts.source }).from(contacts).where(sql`${contacts.source} is not null`).orderBy(contacts.source),
  ]);

  const today = todayISO();
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const qs = (over: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    const merged = { q, tier: sp.tier, source: sp.source, sort: sp.sort, page: String(page), ...over };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, String(v));
    return `/contacts?${p}`;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="h1">Contacts <span className="muted font-normal">({total.toLocaleString()})</span></h1>
        <div className="flex gap-2">
          <Link href="/contacts/import" className="btn-secondary">Import</Link>
          <Link href="/contacts/new" className="btn-primary">+ New contact</Link>
        </div>
      </div>

      <form className="card card-pad grid gap-3 sm:grid-cols-[1fr_auto_auto_auto_auto]" action="/contacts">
        <input name="q" defaultValue={q} placeholder="Search name, company, phone, property address…" className="input" type="search" />
        <select name="tier" defaultValue={sp.tier ?? ""} className="input">
          <option value="">All tiers</option>
          <option value="A">Tier A</option>
          <option value="B">Tier B</option>
          <option value="C">Tier C</option>
          <option value="none">No tier</option>
        </select>
        <select name="source" defaultValue={sp.source ?? ""} className="input">
          <option value="">All sources</option>
          {sources.map((s) => <option key={s.source} value={s.source!}>{s.source}</option>)}
        </select>
        <select name="sort" defaultValue={sort} className="input">
          <option value="name">Sort: name</option>
          <option value="tier">Sort: tier</option>
          <option value="followup">Sort: next follow-up</option>
          <option value="recent">Sort: recently updated</option>
        </select>
        <button className="btn-secondary">Filter</button>
      </form>

      {rows.length === 0 ? (
        <div className="card card-pad text-center">
          <p className="muted">No contacts{q || sp.tier || sp.source ? " match these filters" : " yet"}.</p>
          {!q && !sp.tier && <Link href="/contacts/import" className="btn-primary mt-3">Import your owner spreadsheet</Link>}
        </div>
      ) : (
        <div className="card divide-y divide-slate-100 overflow-hidden">
          {rows.map((r) => {
            const overdue = r.nextFollowUp && r.nextFollowUp < today;
            return (
              <Link key={r.id} href={`/contacts/${r.id}`} className="flex items-start gap-3 px-4 py-3 hover:bg-slate-50">
                <span className={`mt-0.5 ${r.tier ? `tier-${r.tier}` : "chip bg-slate-100 text-slate-400"} w-6 justify-center`}>{r.tier ?? "–"}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className="font-medium">{r.name}</span>
                    {r.company && r.company !== r.name && <span className="truncate text-sm text-slate-500">{r.company}</span>}
                  </div>
                  <div className="truncate text-sm text-slate-500">
                    {r.firstProperty ?? r.mailingCity ?? ""}
                    {r.propertyCount > 1 && <span className="ml-1 text-slate-400">+{r.propertyCount - 1} more</span>}
                  </div>
                </div>
                <div className="shrink-0 text-right text-xs">
                  {r.phone && <div className="hidden text-slate-500 sm:block">{r.phone}</div>}
                  {r.nextFollowUp && (
                    <div className={overdue ? "font-medium text-red-600" : "text-slate-500"}>
                      {overdue ? "Overdue · " : "Next · "}{fmtDate(r.nextFollowUp)}
                    </div>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {pages > 1 && (
        <div className="flex items-center justify-between text-sm">
          {page > 1 ? <Link href={qs({ page: page - 1 })} className="btn-secondary">← Prev</Link> : <span />}
          <span className="muted">Page {page} of {pages}</span>
          {page < pages ? <Link href={qs({ page: page + 1 })} className="btn-secondary">Next →</Link> : <span />}
        </div>
      )}
    </div>
  );
}
