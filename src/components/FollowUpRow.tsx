import Link from "next/link";
import { fmtDate, daysBetween } from "@/lib/format";
import { completeFollowUp, deleteFollowUp, reopenFollowUp, rescheduleFollowUp, snoozeFollowUp } from "@/app/(app)/follow-ups/actions";

export type FollowUpView = {
  id: number;
  title: string;
  dueDate: string;
  doneAt: Date | null;
  contactId: number | null;
  dealId: number | null;
  contactName?: string | null;
  contactTier?: string | null;
  contactPhone?: string | null;
  dealLabel?: string | null;
  dealKind?: string | null;
};

export function FollowUpRow({ f, today, showLinks = false }: { f: FollowUpView; today: string; showLinks?: boolean }) {
  const diff = daysBetween(today, f.dueDate);
  const done = !!f.doneAt;
  const when =
    done ? `Done` : diff < 0 ? `${-diff}d overdue` : diff === 0 ? "Today" : diff === 1 ? "Tomorrow" : `In ${diff}d`;
  const tone = done ? "text-slate-400" : diff < 0 ? "text-red-600" : diff === 0 ? "text-amber-600" : "text-slate-500";

  return (
    <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <form action={done ? reopenFollowUp.bind(null, f.id) : completeFollowUp.bind(null, f.id)}>
          <button
            aria-label={done ? "Reopen" : "Mark done"}
            className={`mt-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 ${
              done ? "border-emerald-500 bg-emerald-500 text-white" : "border-slate-300 hover:border-emerald-500"
            }`}
          >
            {done && "✓"}
          </button>
        </form>
        <div className="min-w-0 flex-1">
          <div className={`text-sm font-medium ${done ? "text-slate-400 line-through" : ""}`}>{f.title}</div>
          <div className="flex flex-wrap gap-x-3 text-xs">
            <span className={`font-medium ${tone}`}>{when} · {fmtDate(f.dueDate)}</span>
            {showLinks && f.contactId && (
              <Link href={`/contacts/${f.contactId}`} className="text-brand-600 hover:underline">
                {f.contactTier ? `[${f.contactTier}] ` : ""}{f.contactName ?? "Contact"}
              </Link>
            )}
            {showLinks && f.contactPhone && <a href={`tel:${f.contactPhone}`} className="text-brand-600">📞 {f.contactPhone}</a>}
            {showLinks && f.dealId && (
              <Link href={`/deals/${f.dealId}`} className="text-brand-600 hover:underline">
                {f.dealKind === "sale" ? "Sale" : "Lease"}: {f.dealLabel ?? "Deal"}
              </Link>
            )}
          </div>
        </div>
      </div>
      {!done && (
        <div className="flex flex-wrap items-center gap-1 pl-9 sm:pl-0">
          <form action={snoozeFollowUp.bind(null, f.id, 1)}><button className="btn-ghost btn-sm">+1d</button></form>
          <form action={snoozeFollowUp.bind(null, f.id, 7)}><button className="btn-ghost btn-sm">+1w</button></form>
          <form action={snoozeFollowUp.bind(null, f.id, 30)}><button className="btn-ghost btn-sm">+1mo</button></form>
          <form action={rescheduleFollowUp.bind(null, f.id)} className="flex items-center gap-1">
            <input type="date" name="date" defaultValue={f.dueDate} className="input w-36 px-2 py-1 text-xs sm:text-xs" aria-label="New date" />
            <button className="btn-secondary btn-sm">Set</button>
          </form>
          <form action={deleteFollowUp.bind(null, f.id)}><button className="btn-ghost btn-sm text-slate-400" aria-label="Delete">✕</button></form>
        </div>
      )}
    </li>
  );
}
