import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, deals } from "@/db";
import { DealAnalyzer } from "@/components/analyzer/DealAnalyzer";
import { buildInitial } from "@/lib/analyzer-initial";
import { getCommissionDefaults, getThresholds } from "@/lib/settings";
import { saveAnalysis } from "../../actions";

export const metadata = { title: "Analyze deal" };

export default async function AnalyzeDealPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const [d] = await db.select().from(deals).where(eq(deals.id, id));
  if (!d) notFound();
  const [thresholds, comDefaults] = await Promise.all([getThresholds(), getCommissionDefaults()]);
  return (
    <div className="space-y-4">
      <div>
        <Link href={`/deals/${id}`} className="text-sm text-brand-600">← Back to deal</Link>
        <h1 className="h1 mt-1">Analyze: {d.name ?? d.propertyAddress}</h1>
        <p className="muted">Every input is editable and the math updates as you type. Save to keep these inputs with the deal.</p>
      </div>
      <DealAnalyzer
        dealId={id}
        kind={d.kind as "lease" | "sale"}
        initial={buildInitial(d, comDefaults)}
        thresholds={thresholds}
        save={saveAnalysis}
      />
    </div>
  );
}
