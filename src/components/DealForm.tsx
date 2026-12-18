import type { deals } from "@/db/schema";
import { LEASE_TYPES, stagesFor, type DealKind } from "@/lib/constants";
import { Field } from "./ContactForm";
import { ContactPicker } from "./ContactPicker";

type Deal = typeof deals.$inferSelect;

export function DealForm({
  kind,
  action,
  deal,
  contact,
  submitLabel,
}: {
  kind: DealKind;
  action: (fd: FormData) => Promise<void>;
  deal?: Partial<Deal>;
  contact?: { id: number; name: string } | null;
  submitLabel: string;
}) {
  const d = deal ?? {};
  return (
    <form action={action} className="space-y-5">
      <section className="card card-pad grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><Field label="Property address" name="propertyAddress" defaultValue={d.propertyAddress} required autoFocus /></div>
        <Field label="Deal name (optional)" name="name" defaultValue={d.name} placeholder={kind === "lease" ? "e.g. ABC Plumbing – Bay 4" : "e.g. 5th Ave flex sale"} />
        <div>
          <label className="label" htmlFor="stage">Stage</label>
          <select id="stage" name="stage" defaultValue={d.stage ?? stagesFor(kind)[0].key} className="input">
            {stagesFor(kind).map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </div>
        <Field label="Square feet" name="squareFeet" defaultValue={d.squareFeet} inputMode="decimal" />
        <ContactPicker initial={contact} />
      </section>

      {kind === "lease" ? (
        <section className="card card-pad grid gap-4 sm:grid-cols-3">
          <h2 className="h2 sm:col-span-3">Lease terms</h2>
          <Field label="Tenant" name="tenant" defaultValue={d.tenant} />
          <Field label="Landlord" name="landlord" defaultValue={d.landlord} />
          <div>
            <label className="label" htmlFor="leaseType">Lease type</label>
            <select id="leaseType" name="leaseType" defaultValue={d.leaseType ?? "NNN"} className="input">
              {LEASE_TYPES.map((t) => <option key={t}>{t}</option>)}
            </select>
          </div>
          <Field label="Asking rate ($/SF/yr)" name="askingRatePsf" defaultValue={d.askingRatePsf} inputMode="decimal" />
          <Field label="Term (months)" name="termMonths" defaultValue={d.termMonths ?? 60} inputMode="numeric" />
          <Field label="Annual escalation (%)" name="escalationPct" defaultValue={d.escalationPct ?? 3} inputMode="decimal" />
          <div className="sm:col-span-3 grid gap-4 sm:grid-cols-3">
            <Field label="Commission structure" name="commissionStructure" defaultValue={d.commissionStructure} placeholder="e.g. 6% yrs 1–5, 3% after; 50/50 co-broke" />
            <Field label="Commission % (of aggregate rent)" name="commissionPct" defaultValue={d.commissionPct} inputMode="decimal" />
            <Field label="Expected gross commission ($)" name="expectedCommission" defaultValue={d.expectedCommission} inputMode="decimal" placeholder="Blank = % × aggregate rent" />
          </div>
        </section>
      ) : (
        <section className="card card-pad grid gap-4 sm:grid-cols-3">
          <h2 className="h2 sm:col-span-3">Sale terms</h2>
          <Field label="Seller" name="seller" defaultValue={d.seller} />
          <Field label="Buyer" name="buyer" defaultValue={d.buyer} />
          <Field label="Asking price ($)" name="askingPrice" defaultValue={d.askingPrice} inputMode="decimal" />
          <Field label="NOI ($/yr)" name="noi" defaultValue={d.noi} inputMode="decimal" />
          <Field label="Cap rate (%)" name="capRate" defaultValue={d.capRate} inputMode="decimal" placeholder="Blank = NOI ÷ price" />
          <Field label="Commission (%)" name="commissionPct" defaultValue={d.commissionPct} inputMode="decimal" />
          <Field label="Expected gross commission ($)" name="expectedCommission" defaultValue={d.expectedCommission} inputMode="decimal" placeholder="Blank = % × price" />
        </section>
      )}

      <section className="card card-pad">
        <label className="label" htmlFor="notes">Notes</label>
        <textarea id="notes" name="notes" rows={3} defaultValue={d.notes ?? ""} className="input" />
      </section>

      <div className="flex justify-end">
        <button className="btn-primary">{submitLabel}</button>
      </div>
    </form>
  );
}
