import Link from "next/link";
import { ContactForm } from "@/components/ContactForm";
import { createContact } from "../actions";

export const metadata = { title: "New contact" };

export default function NewContactPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="h1">New contact</h1>
        <Link href="/contacts/import" className="btn-secondary">Import spreadsheet</Link>
      </div>
      <ContactForm action={createContact} submitLabel="Save contact" showProperty />
    </div>
  );
}
