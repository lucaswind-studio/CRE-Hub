"use server";

import { revalidatePath } from "next/cache";
import { db, settings } from "@/db";
import { requireAuth } from "@/lib/auth";
import { parseNum } from "@/lib/format";
import { DEFAULT_THRESHOLDS } from "@/lib/analyzer";

async function put(key: string, value: unknown) {
  await db.insert(settings).values({ key, value }).onConflictDoUpdate({ target: settings.key, set: { value } });
}

export async function saveSettings(fd: FormData) {
  await requireAuth();
  const n = (k: string, d: number) => parseNum(fd.get(k)) ?? d;
  await put("thresholds", {
    minDscr: n("minDscr", DEFAULT_THRESHOLDS.minDscr),
    marketCapRate: parseNum(fd.get("marketCapRate")),
    minCashOnCash: n("minCashOnCash", DEFAULT_THRESHOLDS.minCashOnCash),
    maxLtv: n("maxLtv", DEFAULT_THRESHOLDS.maxLtv),
    minDebtYield: n("minDebtYield", DEFAULT_THRESHOLDS.minDebtYield),
    minNerPctOfAsking: n("minNerPctOfAsking", DEFAULT_THRESHOLDS.minNerPctOfAsking),
  });
  await put("commission", { coBrokePct: n("coBrokePct", 50), yourSplitPct: n("yourSplitPct", 60) });
  revalidatePath("/", "layout");
}
