"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db, deals, dealDates, dealActivity, followUps } from "@/db";
import { requireAuth } from "@/lib/auth";
import { parseNum, str, todayISO } from "@/lib/format";
import { stagesFor, type DealKind } from "@/lib/constants";
import type { SavedAnalysis } from "@/lib/analyzer";

function dealFields(kind: DealKind, fd: FormData) {
  const stage = str(fd.get("stage"));
  const validStage = stagesFor(kind).some((s) => s.key === stage) ? stage! : stagesFor(kind)[0].key;
  const term = parseNum(fd.get("termMonths"));
  const base = {
    name: str(fd.get("name")),
    propertyAddress: str(fd.get("propertyAddress")) ?? "(no address)",
    stage: validStage,
    squareFeet: parseNum(fd.get("squareFeet")),
    contactId: Number(fd.get("contactId")) || null,
    notes: str(fd.get("notes")),
    expectedCommission: parseNum(fd.get("expectedCommission")),
    commissionPct: parseNum(fd.get("commissionPct")),
  };
  if (kind === "lease") {
    return {
      ...base,
      tenant: str(fd.get("tenant")),
      landlord: str(fd.get("landlord")),
      askingRatePsf: parseNum(fd.get("askingRatePsf")),
      leaseType: str(fd.get("leaseType")),
      termMonths: term == null ? null : Math.round(term),
      escalationPct: parseNum(fd.get("escalationPct")),
      commissionStructure: str(fd.get("commissionStructure")),
    };
  }
  const price = parseNum(fd.get("askingPrice"));
  const noi = parseNum(fd.get("noi"));
  let capRate = parseNum(fd.get("capRate"));
  if (capRate == null && price && noi != null) capRate = Math.round((noi / price) * 10000) / 100;
  return {
    ...base,
    buyer: str(fd.get("buyer")),
    seller: str(fd.get("seller")),
    askingPrice: price,
    noi,
    capRate,
  };
}

function touch(id?: number) {
  revalidatePath("/", "layout");
  if (id) revalidatePath(`/deals/${id}`);
}

export async function createDeal(kind: DealKind, fd: FormData) {
  await requireAuth();
  const [row] = await db.insert(deals).values({ kind, ...dealFields(kind, fd) }).returning({ id: deals.id });
  await db.insert(dealActivity).values({ dealId: row.id, date: todayISO(), body: "Deal created." });
  touch();
  redirect(`/deals/${row.id}`);
}

export async function updateDeal(id: number, kind: DealKind, fd: FormData) {
  await requireAuth();
  await db.update(deals).set({ ...dealFields(kind, fd), updatedAt: new Date() }).where(eq(deals.id, id));
  touch(id);
  redirect(`/deals/${id}`);
}

export async function setDealStage(id: number, fd: FormData) {
  await requireAuth();
  const stage = str(fd.get("stage"));
  const [d] = await db.select({ kind: deals.kind, stage: deals.stage }).from(deals).where(eq(deals.id, id));
  if (!d || !stage || !stagesFor(d.kind as DealKind).some((s) => s.key === stage) || stage === d.stage) return;
  const label = (k: string) => stagesFor(d.kind as DealKind).find((s) => s.key === k)?.label ?? k;
  await db.update(deals).set({ stage, updatedAt: new Date() }).where(eq(deals.id, id));
  await db.insert(dealActivity).values({ dealId: id, date: todayISO(), body: `Stage: ${label(d.stage)} → ${label(stage)}` });
  touch(id);
}

export async function deleteDeal(id: number) {
  await requireAuth();
  const [d] = await db.select({ kind: deals.kind }).from(deals).where(eq(deals.id, id));
  await db.delete(deals).where(eq(deals.id, id));
  touch();
  redirect(`/deals/${d?.kind === "sale" ? "sale" : "lease"}`);
}

export async function addDealDate(dealId: number, fd: FormData) {
  await requireAuth();
  const label = str(fd.get("label"));
  const date = str(fd.get("date"));
  if (!label || !date) return;
  await db.insert(dealDates).values({ dealId, label, date });
  if (fd.get("remind") === "on") {
    const [d] = await db.select({ name: deals.name, addr: deals.propertyAddress }).from(deals).where(eq(deals.id, dealId));
    await db.insert(followUps).values({ dealId, dueDate: date, title: `${label}: ${d?.name ?? d?.addr ?? "deal"}` });
  }
  touch(dealId);
}

export async function toggleDealDate(dealId: number, dateId: number, done: boolean) {
  await requireAuth();
  await db.update(dealDates).set({ done }).where(and(eq(dealDates.id, dateId), eq(dealDates.dealId, dealId)));
  touch(dealId);
}

export async function deleteDealDate(dealId: number, dateId: number) {
  await requireAuth();
  await db.delete(dealDates).where(and(eq(dealDates.id, dateId), eq(dealDates.dealId, dealId)));
  touch(dealId);
}

export async function addActivity(dealId: number, fd: FormData) {
  await requireAuth();
  const body = str(fd.get("body"));
  if (!body) return;
  await db.insert(dealActivity).values({ dealId, date: str(fd.get("date")) ?? todayISO(), body });
  const next = str(fd.get("nextFollowUp"));
  if (next) {
    const [d] = await db.select({ name: deals.name, addr: deals.propertyAddress }).from(deals).where(eq(deals.id, dealId));
    await db.insert(followUps).values({ dealId, dueDate: next, title: str(fd.get("followUpTitle")) ?? `Follow up: ${d?.name ?? d?.addr ?? "deal"}` });
  }
  await db.update(deals).set({ updatedAt: new Date() }).where(eq(deals.id, dealId));
  touch(dealId);
}

export async function deleteActivity(dealId: number, activityId: number) {
  await requireAuth();
  await db.delete(dealActivity).where(and(eq(dealActivity.id, activityId), eq(dealActivity.dealId, dealId)));
  touch(dealId);
}

/** Saves analyzer inputs to the deal; optionally writes the computed commission back to the deal. */
export async function saveAnalysis(dealId: number, analysis: SavedAnalysis, expectedCommission?: number | null) {
  await requireAuth();
  const set: Partial<typeof deals.$inferInsert> = { analysis, updatedAt: new Date() };
  if (expectedCommission != null && Number.isFinite(expectedCommission)) {
    set.expectedCommission = Math.round(expectedCommission * 100) / 100;
  }
  await db.update(deals).set(set).where(eq(deals.id, dealId));
  touch(dealId);
  return { ok: true };
}
