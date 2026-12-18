import "server-only";
import { desc, eq, sql } from "drizzle-orm";
import { db, deals, contacts } from "@/db";
import { stagesFor, type DealKind } from "./constants";
import { dealValue, expectedCommission } from "./deals";

export async function loadDeals(kind: DealKind) {
  const rows = await db
    .select({
      deal: deals,
      contactName: contacts.name,
      nextDate: sql<string | null>`(select min(dd.date)::text from deal_dates dd where dd.deal_id = ${deals.id} and not dd.done)`,
    })
    .from(deals)
    .leftJoin(contacts, eq(contacts.id, deals.contactId))
    .where(eq(deals.kind, kind))
    .orderBy(desc(deals.updatedAt));
  return rows.map((r) => ({
    ...r.deal,
    contactName: r.contactName,
    nextDate: r.nextDate,
    value: dealValue(r.deal),
    commission: expectedCommission(r.deal),
  }));
}

export type PipelineDeal = Awaited<ReturnType<typeof loadDeals>>[number];

export function summarize(kind: DealKind, list: PipelineDeal[]) {
  return stagesFor(kind).map((s) => {
    const inStage = list.filter((d) => d.stage === s.key);
    return {
      key: s.key,
      label: s.label,
      count: inStage.length,
      value: inStage.reduce((a, d) => a + (d.value ?? 0), 0),
      commission: inStage.reduce((a, d) => a + (d.commission ?? 0), 0),
    };
  });
}

/** Stages that count as "active pipeline" (not closed/executed and not dead). */
export const OPEN_STAGES: Record<DealKind, string[]> = {
  lease: ["prospecting", "touring", "loi", "lease_out"],
  sale: ["listed", "under_contract", "due_diligence"],
};

import { and, asc, isNull, isNotNull, lte } from "drizzle-orm";
import { followUps } from "@/db";
import type { FollowUpView } from "@/components/FollowUpRow";

export async function loadFollowUps(opts: { done?: boolean; until?: string; order?: "asc" | "desc"; limit?: number }): Promise<FollowUpView[]> {
  const where = [opts.done ? isNotNull(followUps.doneAt) : isNull(followUps.doneAt)];
  if (opts.until) where.push(lte(followUps.dueDate, opts.until));
  const rows = await db
    .select({
      f: followUps,
      contactName: contacts.name,
      contactTier: contacts.tier,
      contactPhone: contacts.phone,
      dealName: deals.name,
      dealAddr: deals.propertyAddress,
      dealKind: deals.kind,
    })
    .from(followUps)
    .leftJoin(contacts, eq(contacts.id, followUps.contactId))
    .leftJoin(deals, eq(deals.id, followUps.dealId))
    .where(and(...where))
    .orderBy(
      opts.done ? desc(followUps.doneAt) : opts.order === "desc" ? desc(followUps.dueDate) : asc(followUps.dueDate),
      sql`${contacts.tier} asc nulls last`,
      asc(followUps.id),
    )
    .limit(opts.limit ?? 500);
  return rows.map((r) => ({
    ...r.f,
    contactName: r.contactName,
    contactTier: r.contactTier,
    contactPhone: r.contactPhone,
    dealLabel: r.dealName ?? r.dealAddr,
    dealKind: r.dealKind,
  }));
}
