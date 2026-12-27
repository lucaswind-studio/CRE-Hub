"use client";

import Link from "next/link";
import { useActionState } from "react";
import { saveTerm, type TermFormState, type TermValues } from "@/app/(app)/training/actions";
import { Field } from "@/components/ContactForm";
import { MODULES } from "@/lib/training";

export function TermForm({ id, initial, returnTo }: { id: number | null; initial?: TermValues; returnTo: string }) {
  const [state, action, pending] = useActionState<TermFormState, FormData>(saveTerm.bind(null, id), { attempt: 0 });
  const v = state.values ?? initial;
  return (
    // The key remounts the fields with what was typed, because React clears a form after its action runs.
    <form key={state.attempt} action={action} className="card card-pad space-y-4">
      <input type="hidden" name="returnTo" value={returnTo} />
      <Field label="Term" name="term" defaultValue={v?.term} required maxLength={200} autoFocus={id == null} autoComplete="off" />
      {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      {state.existing && (
        <div role="alert" className="flag-warn rounded-lg border p-3 text-sm">
          <p className="font-medium">You already have this one: {state.existing.term}{state.existing.archived && " (archived)"}</p>
          <p className="mt-1">{state.existing.definition ?? "It still needs a definition."}</p>
          <Link href={`/training/terms/${state.existing.id}?returnTo=${encodeURIComponent(returnTo)}`} className="btn-secondary btn-sm mt-2">Open that card</Link>
        </div>
      )}
      {id == null && (
        <div className="flex items-center justify-between gap-3">
          <p className="muted">Only the term is required. You can fill in the rest later.</p>
          <button className="btn-primary shrink-0" disabled={pending}>{pending ? "Saving…" : "Save term"}</button>
        </div>
      )}
      <div>
        <label className="label" htmlFor="module">Module</label>
        <select id="module" name="module" className="input" defaultValue={v?.module ?? "leasing"}>
          {MODULES.map((m) => <option key={m.key} value={m.key}>{m.name}</option>)}
        </select>
      </div>
      <Area label="Definition" name="definition" value={v?.definition} />
      <Area label={'"Use it" question'} name="applyQuestion" value={v?.applyQuestion} />
      <Area label={'"Use it" answer'} name="applyAnswer" value={v?.applyAnswer} />
      <Field label="Where I heard it" name="heardWhere" defaultValue={v?.heardWhere} autoComplete="off" />
      <div className="flex justify-end gap-2">
        <Link href={returnTo} className="btn-ghost">Cancel</Link>
        <button className="btn-primary" disabled={pending}>{pending ? "Saving…" : id == null ? "Save term" : "Save changes"}</button>
      </div>
    </form>
  );
}

function Area({ label, name, value }: { label: string; name: string; value?: string }) {
  return (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <textarea id={name} name={name} rows={3} maxLength={4000} defaultValue={value} className="input" />
    </div>
  );
}
