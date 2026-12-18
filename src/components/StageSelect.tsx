"use client";

/** Stage dropdown that submits its parent form on change (one tap on a phone). */
export function StageSelect({ stages, value }: { stages: { key: string; label: string }[]; value: string }) {
  return (
    <select
      name="stage"
      defaultValue={value}
      className="input w-auto py-1.5"
      onChange={(e) => e.currentTarget.form?.requestSubmit()}
      aria-label="Stage"
    >
      {stages.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
    </select>
  );
}
