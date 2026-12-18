"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, followUps } from "@/db";
import { requireAuth } from "@/lib/auth";
import { addDaysISO, str, todayISO } from "@/lib/format";

function refresh() {
  revalidatePath("/", "layout");
}

export async function completeFollowUp(id: number) {
  await requireAuth();
  await db.update(followUps).set({ doneAt: new Date() }).where(eq(followUps.id, id));
  refresh();
}

export async function reopenFollowUp(id: number) {
  await requireAuth();
  await db.update(followUps).set({ doneAt: null }).where(eq(followUps.id, id));
  refresh();
}

/** Snooze by N days from today (not from the old due date, so overdue items land in the future). */
export async function snoozeFollowUp(id: number, days: number) {
  await requireAuth();
  await db.update(followUps).set({ dueDate: addDaysISO(todayISO(), days) }).where(eq(followUps.id, id));
  refresh();
}

export async function rescheduleFollowUp(id: number, fd: FormData) {
  await requireAuth();
  const date = str(fd.get("date"));
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
  await db.update(followUps).set({ dueDate: date }).where(eq(followUps.id, id));
  refresh();
}

export async function deleteFollowUp(id: number) {
  await requireAuth();
  await db.delete(followUps).where(eq(followUps.id, id));
  refresh();
}

export async function createFollowUp(fd: FormData) {
  await requireAuth();
  const title = str(fd.get("title"));
  const dueDate = str(fd.get("dueDate")) ?? todayISO();
  const contactId = Number(fd.get("contactId")) || null;
  const dealId = Number(fd.get("dealId")) || null;
  if (!title) return;
  await db.insert(followUps).values({ title, dueDate, contactId, dealId });
  refresh();
  const back = str(fd.get("returnTo"));
  redirect(back && back.startsWith("/") && !back.startsWith("//") ? back : "/follow-ups");
}
