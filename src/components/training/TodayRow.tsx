import Link from "next/link";
import type { Daily } from "@/lib/training-data";

/** The one slim Training row on the dashboard. */
export function TodayRow({ daily: { streak, due, answered, remaining } }: { daily: Pick<Daily, "streak" | "due" | "answered" | "remaining"> }) {
  return (
    <section className="card flex items-center justify-between gap-3 px-4 py-2.5">
      <p className="min-w-0 text-sm">
        <Link href="/training" className="font-semibold hover:text-brand-700">Training</Link>
        <span className="text-slate-500"> · {streak}-day streak · {due} due</span>
      </p>
      {remaining > 0 ? (
        <Link href="/training/session" className="btn-primary btn-sm shrink-0">{answered === 0 ? "Start" : "Continue"}</Link>
      ) : (
        <span className="chip shrink-0 bg-emerald-100 text-emerald-800">Done for today</span>
      )}
    </section>
  );
}
