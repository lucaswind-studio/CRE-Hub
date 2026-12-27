import Link from "next/link";
import { todayISO } from "@/lib/format";
import { isDue, LEARNED_BOX, MODULES } from "@/lib/training";
import { isUsable, loadCards, loadDrills, loadScenarios } from "@/lib/training-data";

export const metadata = { title: "Training" };

export default async function TrainingPage() {
  const [cards, drills, scenarios] = await Promise.all([loadCards(), loadDrills(), loadScenarios()]);
  const today = todayISO();
  const usable = cards.filter(isUsable);
  const undefinedCount = cards.filter((c) => !c.archivedAt && !c.definition).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="h1">Training</h1>
        <div className="flex gap-2">
          <Link href="/training/terms" className="btn-secondary">All terms</Link>
          <Link href="/training/terms/new?returnTo=/training" className="btn-primary">+ Add term</Link>
        </div>
      </div>

      {undefinedCount > 0 && (
        <Link href="/training/terms?view=undefined" className="card card-pad block text-sm hover:border-brand-500">
          <span className="font-medium">{undefinedCount} {undefinedCount === 1 ? "term needs" : "terms need"} a definition</span>
          <span className="text-slate-500"> before you can practice {undefinedCount === 1 ? "it" : "them"} →</span>
        </Link>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {MODULES.map((m) => {
          const mine = usable.filter((c) => c.module === m.key);
          const learned = mine.filter((c) => (c.progress?.box ?? 1) >= LEARNED_BOX).length;
          const due = [...mine, ...[...drills, ...scenarios].filter((d) => d.module === m.key)].filter((c) => c.progress && isDue(c.progress, today)).length;
          return (
            <section key={m.key} className="card card-pad">
              <h2 className="h2">{m.name}</h2>
              <p className="muted">{m.covers}</p>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full bg-brand-600" style={{ width: `${mine.length ? (learned / mine.length) * 100 : 0}%` }} />
              </div>
              <p className="mt-2 text-sm text-slate-600">
                {learned} of {mine.length} cards learned{due > 0 && <span className="text-amber-600"> · {due} due</span>}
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

      <p className="text-xs text-slate-500">
        Practice content, not legal or tax advice. Florida rules checked December 2026. Confirm with your broker.
      </p>
    </div>
  );
}
