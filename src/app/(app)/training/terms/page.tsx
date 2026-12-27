import Link from "next/link";
import { isDue, isModuleKey, LEARNED_BOX, moduleName, MODULES } from "@/lib/training";
import { loadCards, type LoadedCard } from "@/lib/training-data";
import { todayISO } from "@/lib/format";

export const metadata = { title: "Training terms" };

const VIEWS = [
  { key: "all", label: "All terms", match: (c: LoadedCard) => !c.archivedAt },
  { key: "mine", label: "My terms", match: (c: LoadedCard) => !c.archivedAt && c.isCustom },
  { key: "undefined", label: "Needs a definition", match: (c: LoadedCard) => !c.archivedAt && !c.definition },
  { key: "archived", label: "Archived", match: (c: LoadedCard) => !!c.archivedAt },
];

export default async function TermsPage({ searchParams }: { searchParams: Promise<{ q?: string; module?: string; view?: string }> }) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const mod = isModuleKey(sp.module) ? sp.module : "";
  const view = VIEWS.find((v) => v.key === sp.view) ?? VIEWS[0];

  const words = q.toLowerCase();
  const matching = (await loadCards()).filter(
    (c) => (!mod || c.module === mod) && (!words || [c.term, c.definition, c.heardWhere].some((t) => t?.toLowerCase().includes(words))),
  );
  const rows = matching.filter(view.match).sort((a, b) => a.term.localeCompare(b.term));
  const today = todayISO();

  const href = (key: string) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (mod) p.set("module", mod);
    if (key !== "all") p.set("view", key);
    const s = p.toString();
    return `/training/terms${s ? `?${s}` : ""}`;
  };
  const here = encodeURIComponent(href(view.key));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="h1">Terms <span className="muted font-normal">({rows.length})</span></h1>
        <div className="flex gap-2">
          <Link href="/training" className="btn-secondary">Training</Link>
          <Link href={`/training/terms/new?returnTo=${here}`} className="btn-primary">+ Add term</Link>
        </div>
      </div>

      <form key={`${q}|${mod}|${view.key}`} className="card card-pad grid gap-3 sm:grid-cols-[1fr_auto_auto]" action="/training/terms">
        {view.key !== "all" && <input type="hidden" name="view" value={view.key} />}
        <input name="q" defaultValue={q} placeholder="Search terms and definitions…" aria-label="Search terms" className="input" type="search" />
        <select name="module" defaultValue={mod} aria-label="Module" className="input">
          <option value="">All modules</option>
          {MODULES.map((m) => <option key={m.key} value={m.key}>{m.name}</option>)}
        </select>
        <button className="btn-secondary">Search</button>
      </form>

      <div className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        {VIEWS.map((v) => (
          <Link key={v.key} href={href(v.key)} className={`chip whitespace-nowrap px-3 py-1.5 ${v === view ? "bg-brand-600 text-white" : "border border-slate-200 bg-white text-slate-700"}`}>
            {v.label} ({matching.filter(v.match).length})
          </Link>
        ))}
      </div>

      {rows.length === 0 ? (
        <div className="card card-pad muted text-center">
          {q || mod ? "No terms match." : view.key === "mine" ? "You haven't added any terms yet." : "Nothing here."}
        </div>
      ) : (
        <div className="card divide-y divide-slate-100 overflow-hidden">
          {rows.map((c) => (
            <Link key={c.id} href={`/training/terms/${c.id}?returnTo=${here}`} className="block px-4 py-3 hover:bg-slate-50">
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-medium">{c.term}</span>
                <span className="shrink-0 text-xs text-slate-500">{status(c, today)}</span>
              </div>
              <div className="line-clamp-2 text-sm text-slate-500">{c.definition ?? <span className="text-amber-700">Needs a definition</span>}</div>
              <div className="mt-0.5 text-xs text-slate-400">
                {moduleName(c.module)}{c.isCustom && " · My term"}{c.heardWhere && ` · Heard: ${c.heardWhere}`}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function status(c: LoadedCard, today: string): string {
  if (!c.definition) return "";
  if (!c.progress) return "New";
  if (isDue(c.progress, today)) return "Due";
  return c.progress.box >= LEARNED_BOX ? "Learned" : "Learning";
}
