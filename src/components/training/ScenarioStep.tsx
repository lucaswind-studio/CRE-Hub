"use client";

import { useEffect, useRef, useState } from "react";
import type { ScenarioItem } from "@/lib/training-data";
import { BIG, useKeys, type StepProps } from "./step";

export function ScenarioStep({ item: { scenario }, save, onAnswer, tap }: StepProps<ScenarioItem>) {
  const { points } = scenario;
  const [revealed, setRevealed] = useState(false);
  const [covered, setCovered] = useState<string[]>([]);
  const [done, setDone] = useState(false);
  const answer = useRef<HTMLElement>(null);
  const all = covered.length === points.length;

  useEffect(() => {
    if (revealed) answer.current?.scrollIntoView({ block: "nearest" });
  }, [revealed]);

  const reveal = () => tap(() => setRevealed(true));
  const toggle = (p: string) => {
    if (!done) setCovered((c) => (c.includes(p) ? c.filter((x) => x !== p) : [...c, p]));
  };
  const finish = () => tap(() => {
    if (done) return;
    setDone(true);
    onAnswer(all, { advance: true, leftOut: points.filter((p) => !covered.includes(p)) });
  });

  useKeys((key) => {
    if (save === "failed") return false;
    if (!revealed) {
      if (key !== " " && key !== "Enter") return false;
      reveal();
      return true;
    }
    const n = Number(key);
    if (n >= 1 && n <= points.length) toggle(points[n - 1]);
    else if (key === "Enter") finish();
    else return false;
    return true;
  });

  return (
    <>
      <section className="card card-pad">
        <p className="label">Say your answer out loud</p>
        {scenario.setup && <p className="text-sm text-slate-600">{scenario.setup}</p>}
        <p className="mt-1 text-xl font-semibold leading-snug">&ldquo;{scenario.line}&rdquo;</p>
      </section>

      {revealed && (
        <section ref={answer} className="card card-pad scroll-mt-16 space-y-4">
          <div>
            <h2 className="label">A strong answer</h2>
            <p className="text-lg leading-snug">{scenario.strong}</p>
          </div>
          <div>
            <h2 className="label">Tick what you covered</h2>
            <div className="space-y-2">
              {points.map((p, i) => {
                const on = covered.includes(p);
                return (
                  <button
                    key={p}
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    disabled={done}
                    onClick={() => toggle(p)}
                    className={`flex min-h-12 w-full items-center gap-3 rounded-lg border px-3 py-2 text-left ${
                      on ? "border-emerald-500 bg-emerald-50 text-emerald-900" : "border-slate-300 bg-white hover:border-brand-500"
                    }`}
                  >
                    <span aria-hidden className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 text-sm font-bold ${on ? "border-emerald-500 bg-emerald-500 text-white" : "border-slate-300"}`}>
                      {on && "✓"}
                    </span>
                    <span className="flex-1">{p}</span>
                    <span aria-hidden className="hidden text-xs text-slate-400 lg:inline">{i + 1}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <p className="text-sm text-slate-600"><span className="font-medium text-slate-800">Avoid:</span> {scenario.avoid}</p>
        </section>
      )}

      <div className="mt-auto space-y-2">
        {!revealed ? (
          <button type="button" className={`btn-primary ${BIG}`} onClick={reveal}>Show a strong answer</button>
        ) : save !== "failed" ? (
          <>
            <p className="text-center text-sm text-slate-600" aria-live="polite">
              {covered.length} of {points.length} points. {all ? "Counts as right." : "Cover them all to count it as right."}
            </p>
            <button type="button" className={`btn-primary ${BIG}`} disabled={done} onClick={finish}>{done ? "Saving…" : "Save and go on"}</button>
          </>
        ) : null}
        <p className="hidden text-center text-xs text-slate-400 lg:block">
          {revealed ? `Press 1 to ${points.length} to tick, Enter to save` : "Space shows the answer"}
        </p>
      </div>
    </>
  );
}
