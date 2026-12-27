import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { ConfirmButton } from "@/components/ConfirmButton";
import { TermForm } from "@/components/training/TermForm";
import { db, trainingCards } from "@/db";
import { safeReturnTo } from "@/lib/return-to";
import { deleteTerm, setTermArchived } from "../../actions";

export const metadata = { title: "Edit term" };

export default async function EditTermPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ returnTo?: string }>;
}) {
  const [{ id }, { returnTo }] = await Promise.all([params, searchParams]);
  if (!/^\d{1,9}$/.test(id)) notFound();
  const [card] = await db.select().from(trainingCards).where(eq(trainingCards.id, Number(id)));
  if (!card) notFound();
  const archived = !!card.archivedAt;
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="h1">Edit term {archived && <span className="chip bg-slate-200 text-slate-700">Archived</span>}</h1>
      <TermForm
        key={card.id}
        id={card.id}
        returnTo={safeReturnTo(returnTo, "/training/terms")}
        initial={{
          term: card.term,
          module: card.module,
          definition: card.definition ?? "",
          applyQuestion: card.applyQuestion ?? "",
          applyAnswer: card.applyAnswer ?? "",
          heardWhere: card.heardWhere ?? "",
        }}
      />
      <section className="card card-pad flex flex-wrap items-center justify-between gap-3">
        <p className="muted">{archived ? "This term isn't in practice right now." : "Archived terms stay out of practice. You can restore them."}</p>
        <div className="flex flex-wrap items-center gap-2">
          <form action={setTermArchived.bind(null, card.id, !archived)}>
            <button className="btn-secondary">{archived ? "Restore" : "Archive"}</button>
          </form>
          {card.isCustom && (
            <form action={deleteTerm.bind(null, card.id)}>
              <ConfirmButton message="Delete this term and its progress?">Delete</ConfirmButton>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
