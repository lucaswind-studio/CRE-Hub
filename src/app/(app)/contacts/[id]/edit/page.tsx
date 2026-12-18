import { notFound } from "next/navigation";
import Link from "next/link";
import { eq } from "drizzle-orm";
import { db, contacts } from "@/db";
import { ContactForm } from "@/components/ContactForm";
import { ConfirmButton } from "@/components/ConfirmButton";
import { deleteContact, updateContact } from "../../actions";

export default async function EditContactPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const [c] = await db.select().from(contacts).where(eq(contacts.id, id));
  if (!c) notFound();
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="h1">Edit {c.name}</h1>
        <Link href={`/contacts/${id}`} className="btn-ghost">Cancel</Link>
      </div>
      <ContactForm action={updateContact.bind(null, id)} contact={c} submitLabel="Save changes" />
      <form action={deleteContact.bind(null, id)} className="flex justify-end">
        <ConfirmButton message={`Delete ${c.name}, their properties and conversation history?`} className="btn-danger">
          Delete contact
        </ConfirmButton>
      </form>
    </div>
  );
}
