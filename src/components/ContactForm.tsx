import type { contacts } from "@/db/schema";

type Contact = typeof contacts.$inferSelect;

export function ContactForm({
  action,
  contact,
  submitLabel,
  showProperty = false,
}: {
  action: (fd: FormData) => Promise<void>;
  contact?: Partial<Contact>;
  submitLabel: string;
  showProperty?: boolean;
}) {
  const c = contact ?? {};
  return (
    <form action={action} className="space-y-5">
      <section className="card card-pad grid gap-4 sm:grid-cols-2">
        <Field label="Name" name="name" defaultValue={c.name} required autoFocus />
        <Field label="Company / entity" name="company" defaultValue={c.company} />
        <Field label="Phone" name="phone" type="tel" defaultValue={c.phone} />
        <Field label="Phone 2" name="phone2" type="tel" defaultValue={c.phone2} />
        <Field label="Email" name="email" type="email" defaultValue={c.email} />
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="label" htmlFor="tier">Priority tier</label>
            <select id="tier" name="tier" defaultValue={c.tier ?? ""} className="input">
              <option value="">—</option>
              <option value="A">A</option>
              <option value="B">B</option>
              <option value="C">C</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="source">Source</label>
            <input id="source" name="source" list="sources" defaultValue={c.source ?? ""} className="input" />
            <datalist id="sources">
              <option value="Tax roll" />
              <option value="Referral" />
              <option value="Cold call" />
              <option value="Sign call" />
              <option value="LoopNet / CoStar" />
              <option value="Networking" />
            </datalist>
          </div>
        </div>
      </section>

      <section className="card card-pad grid gap-4 sm:grid-cols-6">
        <h2 className="h2 sm:col-span-6">Mailing address</h2>
        <div className="sm:col-span-6"><Field label="Street" name="mailingAddress" defaultValue={c.mailingAddress} /></div>
        <div className="sm:col-span-3"><Field label="City" name="mailingCity" defaultValue={c.mailingCity} /></div>
        <div className="sm:col-span-1"><Field label="State" name="mailingState" defaultValue={c.mailingState} /></div>
        <div className="sm:col-span-2"><Field label="ZIP" name="mailingZip" defaultValue={c.mailingZip} inputMode="numeric" /></div>
      </section>

      {showProperty && (
        <section className="card card-pad grid gap-4 sm:grid-cols-3">
          <h2 className="h2 sm:col-span-3">Property owned <span className="muted font-normal">(optional, add more later)</span></h2>
          <div className="sm:col-span-2"><Field label="Property address" name="propertyAddress" /></div>
          <Field label="City" name="propertyCity" />
        </section>
      )}

      <section className="card card-pad">
        <label className="label" htmlFor="notes">Notes</label>
        <textarea id="notes" name="notes" rows={4} defaultValue={c.notes ?? ""} className="input" />
      </section>

      <div className="flex justify-end gap-2">
        <button className="btn-primary">{submitLabel}</button>
      </div>
    </form>
  );
}

export function Field({
  label,
  name,
  defaultValue,
  type = "text",
  ...rest
}: {
  label: string;
  name: string;
  defaultValue?: string | number | null;
  type?: string;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "defaultValue">) {
  return (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <input id={name} name={name} type={type} defaultValue={defaultValue ?? ""} className="input" {...rest} />
    </div>
  );
}
