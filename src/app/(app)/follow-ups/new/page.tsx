import { ContactPicker } from "@/components/ContactPicker";
import { createFollowUp } from "../actions";
import { addDaysISO, todayISO } from "@/lib/format";
import { db, deals } from "@/db";
import { desc, notInArray } from "drizzle-orm";

export const metadata = { title: "New follow-up" };

export default async function NewFollowUpPage() {
  const openDeals = await db
    .select({ id: deals.id, kind: deals.kind, name: deals.name, addr: deals.propertyAddress })
    .from(deals)
    .where(notInArray(deals.stage, ["dead", "closed", "executed"]))
    .orderBy(desc(deals.updatedAt))
    .limit(200);
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="h1">New follow-up</h1>
      <form action={createFollowUp} className="card card-pad space-y-4">
        <div>
          <label className="label" htmlFor="title">What</label>
          <input id="title" name="title" required autoFocus className="input" placeholder="Call about lease renewal" />
        </div>
        <div>
          <label className="label" htmlFor="dueDate">When</label>
          <input id="dueDate" name="dueDate" type="date" defaultValue={addDaysISO(todayISO(), 1)} required className="input" />
        </div>
        <ContactPicker label="Contact (optional)" />
        <div>
          <label className="label" htmlFor="dealId">Deal (optional)</label>
          <select id="dealId" name="dealId" className="input" defaultValue="">
            <option value="">—</option>
            {openDeals.map((d) => <option key={d.id} value={d.id}>{d.kind === "lease" ? "Lease" : "Sale"}: {d.name ?? d.addr}</option>)}
          </select>
        </div>
        <div className="flex justify-end"><button className="btn-primary">Save follow-up</button></div>
      </form>
    </div>
  );
}
