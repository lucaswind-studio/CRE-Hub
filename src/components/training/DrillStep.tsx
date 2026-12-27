"use client";

import { useEffect, useRef, useState } from "react";
import { Line } from "@/components/analyzer/ui";
import { parseNum } from "@/lib/format";
import { checkDrill } from "@/lib/training-drills";
import type { DrillItem } from "@/lib/training-data";
import { BIG, useKeys, type StepProps } from "./step";

export function DrillStep({ item: { drill }, save, onAnswer, onNext, tap }: StepProps<DrillItem>) {
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [correct, setCorrect] = useState<boolean | null>(null);
  const answered = correct != null;
  const input = useRef<HTMLInputElement>(null);
  const result = useRef<HTMLElement>(null);

  // With a mouse and keyboard, start typing right away. On a phone that would pop the keyboard over the numbers.
  useEffect(() => {
    if (window.matchMedia("(pointer: fine)").matches) input.current?.focus();
  }, []);
  useEffect(() => {
    if (answered) result.current?.scrollIntoView({ block: "nearest" });
  }, [answered]);

  function submit() {
    if (answered) return;
    const typed = parseNum(text);
    if (typed == null) return setProblem(text.trim() ? "That isn't a number. Try something like 4,437.50." : "Type your answer first.");
    if (drill.choice && !picked) return setProblem(`Pick one too: ${drill.choice.options.join(" or ")}.`);
    const ok = checkDrill(drill, typed, picked);
    setProblem(null);
    setCorrect(ok);
    input.current?.blur(); // closes the phone keyboard
    onAnswer(ok);
  }

  useKeys((key) => {
    if (!answered || key !== "Enter" || save === "failed") return false;
    onNext();
    return true;
  });

  return (
    <form
      className="flex flex-1 flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        tap(submit);
      }}
    >
      <section className="card card-pad">
        <h2 className="text-lg font-semibold leading-snug">{drill.question}</h2>
        <p className="mt-0.5 text-xs text-slate-500">Practice numbers, not market data.</p>
        <div className="mt-2 divide-y divide-slate-100">
          {drill.inputs.map((i) => <Line key={i.label} label={i.label} value={i.value} />)}
        </div>
      </section>

      {!answered ? (
        <div className="mt-auto space-y-3">
          {drill.choice && (
            <fieldset>
              <legend className="label">{drill.choice.prompt}</legend>
              <div className="grid grid-cols-2 gap-2">
                {drill.choice.options.map((o) => (
                  <button
                    key={o}
                    type="button"
                    aria-pressed={picked === o}
                    onClick={() => { setPicked(o); setProblem(null); }}
                    className={`btn border ${BIG} ${picked === o ? "border-brand-600 bg-brand-50 text-brand-700" : "border-slate-300 bg-white text-slate-700"}`}
                  >
                    {o}
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          <div>
            <label className="label" htmlFor="drill-answer">Your answer ({drill.unit})</label>
            <input
              id="drill-answer"
              ref={input}
              className="input min-h-13 text-lg tabular-nums sm:text-lg"
              inputMode="decimal"
              autoComplete="off"
              value={text}
              onChange={(e) => { setText(e.target.value); setProblem(null); }}
              aria-describedby={problem ? "drill-problem" : undefined}
            />
            {problem && <p id="drill-problem" role="alert" className="mt-1 text-sm text-red-700">{problem}</p>}
          </div>
          <button className={`btn-primary ${BIG}`}>Check</button>
        </div>
      ) : (
        <>
          <section ref={result} className="card card-pad scroll-mt-16" aria-live="polite">
            <div className={`flag-${correct ? "good" : "bad"} rounded-lg border p-3`}>
              <p className="font-semibold">{correct ? "Right" : "Not quite"}: {drill.answerText}</p>
              <p className="text-sm">You said {picked && `${picked}, `}{text.trim()}</p>
            </div>
            <div className="mt-3">
              {drill.steps.map((s, i) => <Line key={i} op={s.op} label={s.label} value={s.value} strong={s.strong} />)}
            </div>
            <div className="mt-3 space-y-2 text-sm text-slate-600">
              {!correct && <p><span className="font-medium text-slate-800">Common miss:</span> {drill.miss}</p>}
              <p><span className="font-medium text-slate-800">Why it matters:</span> {drill.why}</p>
            </div>
          </section>
          {save !== "failed" && (
            <button type="button" className={`btn-primary mt-auto ${BIG}`} disabled={save !== "saved"} onClick={onNext}>
              {save === "saving" ? "Saving…" : "Next"}
            </button>
          )}
        </>
      )}
    </form>
  );
}
