import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, deals, contacts } from "@/db";
import { DealForm } from "@/components/DealForm";
import { ConfirmButton } from "@/components/ConfirmButton";
import { deleteDeal, updateDeal } from "../../actions";
import type { DealKind } from "@/lib/constants";

export default async function EditDealPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const [d] = await db.select().from(deals).where(eq(deals.id, id));
  if (!d) notFound();
  const [contact] = d.contactId ? await db.select({ id: contacts.id, name: contacts.name }).from(contacts).where(eq(contacts.id, d.contactId)) : [];
  const kind = d.kind as DealKind;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="h1">Edit deal</h1>
        <Link href={`/deals/${id}`} className="btn-ghost">Cancel</Link>
      </div>
      <DealForm kind={kind} action={updateDeal.bind(null, id, kind)} deal={d} contact={contact ?? null} submitLabel="Save changes" />
      <form action={deleteDeal.bind(null, id)} className="flex justify-end">
        <ConfirmButton message="Delete this deal, its dates and activity?">Delete deal</ConfirmButton>
      </form>
    </div>
  );
}
