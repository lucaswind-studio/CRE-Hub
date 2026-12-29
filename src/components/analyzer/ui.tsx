"use client";

import { useState } from "react";
import type { Flag } from "@/lib/analyzer";

/** Numeric input that keeps the raw text while typing and reports a parsed number. */
export function Num({
  label,
  value,
  onChange,
  prefix,
  suffix,
  step,
  hint,
  allowEmpty,
  readOnly,
}: {
  label: string;
  value: number | null;
  onChange?: (v: number | null) => void;
  prefix?: string;
  suffix?: string;
  step?: number;
  hint?: string;
  allowEmpty?: boolean;
  readOnly?: boolean;
}) {
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? (value == null || Number.isNaN(value) ? "" : String(value));
  return (
    <label className="block">
      <span className="label">{label}</span>
      <span className="relative block">
        {prefix && <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-slate-400">{prefix}</span>}
        <input
          className={`input tabular-nums ${prefix ? "pl-7" : ""} ${suffix ? "pr-12" : ""} ${readOnly ? "bg-slate-100 text-slate-600" : ""}`}
          inputMode="decimal"
          value={shown}
          step={step}
          readOnly={readOnly}
          onChange={(e) => {
            const raw = e.target.value;
            setText(raw);
            const cleaned = raw.replace(/[$,%\s]/g, "");
            if (cleaned === "") onChange?.(allowEmpty ? null : 0);
            else if (!Number.isNaN(Number(cleaned))) onChange?.(Number(cleaned));
          }}
          onBlur={() => setText(null)}
        />
        {suffix && <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-slate-400">{suffix}</span>}
      </span>
      {hint && <span className="mt-0.5 block text-[11px] text-slate-400">{hint}</span>}
    </label>
  );
}

const FLAG_TEXT: Record<Flag, string> = { good: "OK", warn: "Watch", bad: "Weak", none: "" };

export function Metric({
  label,
  value,
  flag = "none",
  math,
  note,
}: {
  label: string;
  value: string;
  flag?: Flag;
  math?: string;
  note?: string;
}) {
  return (
    <div className={`rounded-xl border p-3 flag-${flag}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium uppercase tracking-wide opacity-70">{label}</span>
        {flag !== "none" && (
          <span
            className={`chip ${
              flag === "good" ? "bg-emerald-600 text-white" : flag === "warn" ? "bg-amber-500 text-white" : "bg-red-600 text-white"
            }`}
          >
            {FLAG_TEXT[flag]}
          </span>
        )}
      </div>
      <div className="mt-0.5 text-xl font-semibold tabular-nums">{value}</div>
      {math && <div className="mt-1 text-[11px] leading-snug opacity-75">{math}</div>}
      {note && <div className="mt-1 text-[11px] font-medium leading-snug">{note}</div>}
    </div>
  );
}

/** A line in a "show the math" ledger. */
export function Line({ label, value, op, strong }: { label: string; value: string; op?: "+" | "−" | "=" | "×" | "÷"; strong?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 py-1 text-sm ${strong ? "border-t border-slate-200 font-semibold" : ""}`}>
      <span className="text-slate-600">
        {op && <span className="mr-1.5 inline-block w-3 text-center text-slate-400">{op}</span>}
        {label}
      </span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}
