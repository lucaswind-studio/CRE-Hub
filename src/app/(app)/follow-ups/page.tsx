import Link from "next/link";
import { loadFollowUps } from "@/lib/queries";
import { addDaysISO, todayISO } from "@/lib/format";
import { FollowUpRow, type FollowUpView } from "@/components/FollowUpRow";

export const metadata = { title: "Follow-ups" };

const VIEWS = [
  { key: "open", label: "Upcoming & overdue" },
  { key: "overdue", label: "Overdue" },
  { key: "week", label: "Next 7 days" },
  { key: "done", label: "Done" },
] as const;

export default async function FollowUpsPage({ searchParams }: { searchParams: Promise<{ view?: string; order?: string }> }) {
  const sp = await searchParams;
  const view = VIEWS.some((v) => v.key === sp.view) ? sp.view! : "open";
  const order = sp.order === "desc" ? "desc" : "asc";
  const today = todayISO();

  const items = await loadFollowUps({
    done: view === "done",
    until: view === "overdue" ? addDaysISO(today, -1) : view === "week" ? addDaysISO(today, 7) : undefined,
    order,
    limit: view === "done" ? 100 : 1000,
  });

  const groups: { label: string; tone: string; items: FollowUpView[] }[] =
    view === "done"
      ? [{ label: "Recently completed", tone: "text-slate-500", items }]
      : [
          { label: "Overdue", tone: "text-red-600", items: items.filter((f) => f.dueDate < today) },
          { label: "Today", tone: "text-amber-600", items: items.filter((f) => f.dueDate === today) },
          { label: "Next 7 days", tone: "text-slate-700", items: items.filter((f) => f.dueDate > today && f.dueDate <= addDaysISO(today, 7)) },
          { label: "Later", tone: "text-slate-500", items: items.filter((f) => f.dueDate > addDaysISO(today, 7)) },
        ];
  if (order === "desc") groups.reverse();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="h1">Follow-ups</h1>
        <Link href="/follow-ups/new" className="btn-primary">+ New follow-up</Link>
      </div>
      <div className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        {VIEWS.map((v) => (
          <Link key={v.key} href={`/follow-ups?view=${v.key}&order=${order}`} className={`chip whitespace-nowrap px-3 py-1.5 ${view === v.key ? "bg-brand-600 text-white" : "border border-slate-200 bg-white text-slate-700"}`}>
            {v.label}
          </Link>
        ))}
        {view !== "done" && (
          <Link href={`/follow-ups?view=${view}&order=${order === "asc" ? "desc" : "asc"}`} className="chip ml-auto whitespace-nowrap border border-slate-200 bg-white px-3 py-1.5 text-slate-600">
            Date {order === "asc" ? "↑ soonest first" : "↓ latest first"}
          </Link>
        )}
      </div>
      {items.length === 0 ? (
        <div className="card card-pad muted text-center">Nothing here. 🎉</div>
      ) : (
        groups.filter((g) => g.items.length).map((g) => (
          <section key={g.label} className="card card-pad">
            <h2 className={`h2 ${g.tone}`}>{g.label} <span className="font-normal text-slate-400">({g.items.length})</span></h2>
            <ul className="divide-y divide-slate-100">
              {g.items.map((f) => <FollowUpRow key={f.id} f={f} today={today} showLinks />)}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
