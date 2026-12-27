"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, trainingCards, trainingProgress } from "@/db";
import { requireAuth } from "@/lib/auth";
import { safeReturnTo } from "@/lib/return-to";
import { findDuplicate, MODULE_KEYS } from "@/lib/training";
import { cardKey, ensureStarterCards, loadStreak, saveAnswer } from "@/lib/training-data";

function refresh() {
  revalidatePath("/", "layout");
}

// ---------- Answers ----------

const answerSchema = z.object({
  clientId: z.string().regex(/^[0-9a-f]{32}$/),
  itemKey: z.string().max(100),
  mode: z.enum(["daily", "practice"]),
  correct: z.boolean(),
});

/**
 * The one place every training result is saved.
 * Doesn't refresh any page on purpose: that would rebuild the queue in the middle of a session.
 */
export async function recordAnswer(input: z.input<typeof answerSchema>): Promise<{ ok: boolean }> {
  await requireAuth();
  const parsed = answerSchema.safeParse(input);
  if (!parsed.success) return { ok: false };
  return { ok: await saveAnswer(parsed.data) };
}

/** Called once when the daily session ends: refreshes the other pages and returns the new streak. */
export async function finishSession(): Promise<{ streak: number }> {
  await requireAuth();
  refresh();
  return { streak: await loadStreak() };
}

// ---------- Terms ----------

const optionalText = z
  .string()
  .trim()
  .max(4000, "Keep each field under 4,000 characters.")
  .transform((s) => s || null);

const termSchema = z.object({
  term: z.string().trim().min(1, "Enter a term.").max(200, "Keep the term under 200 characters."),
  module: z.enum(MODULE_KEYS),
  definition: optionalText,
  applyQuestion: optionalText,
  applyAnswer: optionalText,
  heardWhere: optionalText,
});

export type TermValues = Record<keyof z.input<typeof termSchema>, string>;

export type TermFormState = {
  attempt: number; // changes on every submit, so the form can reset to the returned values
  values?: TermValues;
  error?: string;
  existing?: { id: number; term: string; definition: string | null; archived: boolean };
};

function readTerm(fd: FormData): TermValues {
  const get = (k: string) => String(fd.get(k) ?? "");
  return {
    term: get("term"),
    module: get("module") || "leasing",
    definition: get("definition"),
    applyQuestion: get("applyQuestion"),
    applyAnswer: get("applyAnswer"),
    heardWhere: get("heardWhere"),
  };
}

/** Creates a term (id null) or updates one, then goes back to where the user was. */
export async function saveTerm(id: number | null, prev: TermFormState, fd: FormData): Promise<TermFormState> {
  await requireAuth();
  const values = readTerm(fd);
  const attempt = prev.attempt + 1;
  const parsed = termSchema.safeParse(values);
  if (!parsed.success) return { attempt, values, error: parsed.error.issues[0].message };

  await ensureStarterCards();
  const all = await db
    .select({ id: trainingCards.id, term: trainingCards.term, definition: trainingCards.definition, archivedAt: trainingCards.archivedAt })
    .from(trainingCards);
  const dup = findDuplicate(parsed.data.term, all.filter((c) => c.id !== id));
  // Editing the other fields of a card shouldn't be blocked by its own unchanged name.
  const renamed = id == null || all.find((c) => c.id === id)?.term !== parsed.data.term;
  if (dup && renamed) {
    return { attempt, values, existing: { id: dup.id, term: dup.term, definition: dup.definition, archived: !!dup.archivedAt } };
  }

  if (id == null) await db.insert(trainingCards).values({ ...parsed.data, isCustom: true });
  else await db.update(trainingCards).set({ ...parsed.data, updatedAt: new Date() }).where(eq(trainingCards.id, id));
  refresh();
  redirect(safeReturnTo(fd.get("returnTo"), "/training/terms"));
}

export async function setTermArchived(id: number, archived: boolean) {
  await requireAuth();
  await db
    .update(trainingCards)
    .set({ archivedAt: archived ? new Date() : null, updatedAt: new Date() })
    .where(eq(trainingCards.id, id));
  refresh();
}

/** Only terms the user added can be deleted. Starter cards would come back, so they're archived instead. */
export async function deleteTerm(id: number) {
  await requireAuth();
  await db.transaction(async (tx) => {
    const gone = await tx
      .delete(trainingCards)
      .where(and(eq(trainingCards.id, id), eq(trainingCards.isCustom, true)))
      .returning({ id: trainingCards.id });
    if (gone.length) await tx.delete(trainingProgress).where(eq(trainingProgress.itemKey, cardKey(id)));
  });
  refresh();
  redirect("/training/terms");
}
