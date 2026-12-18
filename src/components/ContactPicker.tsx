"use client";

import { useEffect, useState } from "react";
import { searchContacts } from "@/app/(app)/contacts/actions";

type Option = { id: number; name: string; company: string | null; tier: string | null };

export function ContactPicker({
  name = "contactId",
  initial,
  label = "Linked contact",
}: {
  name?: string;
  initial?: { id: number; name: string } | null;
  label?: string;
}) {
  const [selected, setSelected] = useState(initial ?? null);
  const [q, setQ] = useState("");
  const [opts, setOpts] = useState<Option[]>([]);

  useEffect(() => {
    if (q.trim().length < 2) return;
    let live = true;
    const t = setTimeout(async () => {
      const r = await searchContacts(q);
      if (live) setOpts(r);
    }, 200);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q]);

  return (
    <div className="relative">
      <label className="label">{label}</label>
      <input type="hidden" name={name} value={selected?.id ?? ""} />
      {selected ? (
        <div className="input flex items-center justify-between">
          <span className="truncate">{selected.name}</span>
          <button type="button" className="text-slate-400 hover:text-slate-700" onClick={() => setSelected(null)} aria-label="Clear">✕</button>
        </div>
      ) : (
        <input className="input" placeholder="Search contacts…" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
      )}
      {!selected && q.trim().length >= 2 && opts.length > 0 && (
        <ul className="absolute z-30 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-slate-200 bg-white shadow-lg">
          {opts.map((o) => (
            <li key={o.id}>
              <button
                type="button"
                className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-50"
                onClick={() => {
                  setSelected({ id: o.id, name: o.name });
                  setQ("");
                  setOpts([]);
                }}
              >
                {o.tier && <span className={`tier-${o.tier} mr-2`}>{o.tier}</span>}
                {o.name}
                {o.company && o.company !== o.name && <span className="text-slate-500"> · {o.company}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
