import { DealAnalyzer } from "@/components/analyzer/DealAnalyzer";
import { buildInitial } from "@/lib/analyzer-initial";
import { getCommissionDefaults, getThresholds } from "@/lib/settings";

export const metadata = { title: "Quick analyzer" };

export default async function QuickAnalyzePage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const sp = await searchParams;
  const [thresholds, comDefaults] = await Promise.all([getThresholds(), getCommissionDefaults()]);
  const kind = sp.mode === "lease" ? "lease" : "sale";
  return (
    <div className="space-y-4">
      <div>
        <h1 className="h1">Quick analyzer</h1>
        <p className="muted">Run numbers on anything without creating a deal. To keep an analysis, open it from a deal instead.</p>
      </div>
      <DealAnalyzer kind={kind} initial={buildInitial(null, comDefaults)} thresholds={thresholds} />
    </div>
  );
}
