import "server-only";
import { eq } from "drizzle-orm";
import { db, settings } from "@/db";
import { DEFAULT_THRESHOLDS, type Thresholds } from "./analyzer";

export async function getThresholds(): Promise<Thresholds> {
  const [row] = await db.select().from(settings).where(eq(settings.key, "thresholds"));
  return { ...DEFAULT_THRESHOLDS, ...((row?.value as Partial<Thresholds>) ?? {}) };
}

export async function getCommissionDefaults(): Promise<{ coBrokePct: number; yourSplitPct: number }> {
  const [row] = await db.select().from(settings).where(eq(settings.key, "commission"));
  return { coBrokePct: 50, yourSplitPct: 60, ...((row?.value as object) ?? {}) };
}
