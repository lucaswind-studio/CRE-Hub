import Link from "next/link";
import { fmtPct } from "@/lib/format";
import { isDue, LEARNED_BOX, MODULES } from "@/lib/training";
import { loadAccuracy, loadDaily, weakestItems } from "@/lib/training-data";

export const metadata = { title: "Training" };

export default async function TrainingPage() {
  const [daily, accuracy] = await Promise.all([loadDaily(), loadAccuracy()]);
  const { today, cards, drills, scenarios, answered, remaining } = daily;
  const weak = weakestItems(daily);
  const undefinedCount = daily.allCards.filter((c) => !c.archivedAt && !c.definition).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="h1">Training</h1>
        <div className="flex gap-2">
          <Link href="/training/terms" className="btn-secondary">All terms</Link>
          <Link href="/training/terms/new?returnTo=/training" className="btn-primary">+ Add term</Link>
        </div>
      </div>

      <section className="card card-pad space-y-3">
        <div className="flex justify-around text-center">
          <Stat value={daily.streak} label="Day streak" />
          <Stat value={daily.due} label="Due now" />
          <Stat value={`${answered}/${answered + remaining}`} label="Today" />
        </div>
        {remaining > 0 ? (
          <Link href="/training/session" className="btn-primary min-h-13 w-full text-base">
            {answered === 0 ? "Start today's 10 minutes" : `Continue: ${remaining} left today`}
          </Link>
        ) : (
          <Link href="/training/session" className="flag-good flex min-h-13 items-center justify-center rounded-lg border px-3 text-center font-medium">
            Done for today: {daily.right} of {answered} right
          </Link>
        )}
      </section>

      {undefinedCount > 0 && (
        <Link href="/training/terms?view=undefined" className="card card-pad block text-sm hover:border-brand-500">
          <span className="font-medium">{undefinedCount} {undefinedCount === 1 ? "term needs" : "terms need"} a definition</span>
          <span className="text-slate-500"> before you can practice {undefinedCount === 1 ? "it" : "them"} →</span>
        </Link>
      )}

      <div id="practice" className="grid scroll-mt-16 gap-3 sm:grid-cols-2">
        {MODULES.map((m) => {
          const mine = cards.filter((c) => c.module === m.key);
          const learned = mine.filter((c) => (c.progress?.box ?? 1) >= LEARNED_BOX).length;
          const share = accuracy.get(m.key);
          const due = [...mine, ...[...drills, ...scenarios].filter((d) => d.module === m.key)].filter((c) => c.progress && isDue(c.progress, today)).length;
          return (
            <section key={m.key} className="card card-pad">
              <h2 className="h2">{m.name}</h2>
              <p className="muted">{m.covers}</p>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full bg-brand-600" style={{ width: `${mine.length ? (learned / mine.length) * 100 : 0}%` }} />
              </div>
              <p className="mt-2 text-sm text-slate-600">
                {learned} of {mine.length} cards learned{share != null && ` · ${fmtPct(share * 100, 0)} right`}{due > 0 && <span className="text-amber-600"> · {due} due</span>}
              </p>
              <div className="mt-3 flex gap-2">
                {mine.length > 0 && (
                  <Link href={`/training/practice?module=${m.key}&type=cards`} className="btn-secondary flex-1">Cards</Link>
                )}
                <Link href={`/training/practice?module=${m.key}&type=math`} className="btn-secondary flex-1">Math</Link>
                <Link href={`/training/practice?module=${m.key}&type=scenarios`} className="btn-secondary flex-1">Scenarios</Link>
              </div>
            </section>
          );
        })}
      </div>

      {weak.length > 0 && (
        <section className="card card-pad">
          <h2 className="h2">Weakest items</h2>
          <ul className="mt-1 divide-y divide-slate-100">
            {weak.map((w) => (
              <li key={w.itemKey}>
                <Link href={w.href} className="flex items-baseline justify-between gap-3 py-2.5 text-sm hover:text-brand-700">
                  <span><span className="font-medium">{w.label}</span> <span className="text-xs text-slate-500">{w.type}</span></span>
                  <span className="shrink-0 text-xs tabular-nums text-slate-500">{w.progress!.timesRight} of {w.progress!.timesSeen} right</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="text-xs text-slate-500">
        &ldquo;Right&rdquo; covers the last 30 days. A card is learned at box 3 or higher.
      </p>
      <p className="text-xs text-slate-500">
        Practice content, not legal or tax advice. Florida rules checked December 2026. Confirm with your broker.
      </p>
    </div>
  );
}

function Stat({ value, label }: { value: number | string; label: string }) {
  return (
    <div>
      <div className="text-2xl font-semibold tabular-nums">{value}</div>
      <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{label}</div>
    </div>
  );
}
