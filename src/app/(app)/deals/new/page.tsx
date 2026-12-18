import { eq } from "drizzle-orm";
import { db, contacts } from "@/db";
import { DealForm } from "@/components/DealForm";
import { createDeal } from "../actions";
import Link from "next/link";
import type { DealKind } from "@/lib/constants";

export const metadata = { title: "New deal" };

export default async function NewDealPage({ searchParams }: { searchParams: Promise<{ kind?: string; contactId?: string }> }) {
  const sp = await searchParams;
  const kind: DealKind = sp.kind === "sale" ? "sale" : "lease";
  const cid = Number(sp.contactId);
  const [contact] = cid ? await db.select({ id: contacts.id, name: contacts.name }).from(contacts).where(eq(contacts.id, cid)) : [];
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="h1">New {kind === "lease" ? "lease" : "sale"} deal</h1>
        <Link href={`/deals/new?kind=${kind === "lease" ? "sale" : "lease"}${cid ? `&contactId=${cid}` : ""}`} className="btn-ghost">
          Switch to {kind === "lease" ? "sale" : "lease"}
        </Link>
      </div>
      <DealForm kind={kind} action={createDeal.bind(null, kind)} contact={contact ?? null} submitLabel="Create deal" />
    </div>
  );
}
