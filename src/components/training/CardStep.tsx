"use client";

import { useState } from "react";
import type { CardItem } from "@/lib/training-data";
import { BIG, useKeys, type StepProps } from "./step";

export function CardStep({ item, save, onAnswer, onNext, tap }: StepProps<CardItem>) {
  const [revealed, setRevealed] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [grade, setGrade] = useState<boolean | null>(null);
  const answered = picked != null || grade != null;

  const pick = (choice: string) => tap(() => {
    if (answered) return;
    setPicked(choice);
    onAnswer(choice === item.term);
  });
  const reveal = () => tap(() => setRevealed(true));
  const gradeSelf = (correct: boolean) => tap(() => {
    if (answered) return;
    setGrade(correct);
    onAnswer(correct, { advance: true }); // the answer is already on screen, so go straight on
  });

  useKeys((key) => {
    const n = Number(key);
    if (save === "failed") return false;
    if (item.mode === "choice") {
      if (!answered && n >= 1 && n <= item.choices.length) pick(item.choices[n - 1]);
      else if (answered && key === "Enter") onNext();
      else return false;
    } else if (!revealed) {
      if (key !== " " && key !== "Enter") return false;
      reveal();
    } else if (n === 1 || n === 2) gradeSelf(n === 2);
    else return false;
    return true;
  });

  return (
    <>
      <section className="card card-pad" aria-live="polite">
        {item.mode === "choice" ? (
          <>
            <p className="label">Which term is this?</p>
            <p className="text-lg leading-snug">{item.definition}</p>
          </>
        ) : item.mode === "flip" ? (
          <>
            <p className="label">Say what it means</p>
            <p className="text-2xl font-semibold leading-snug">{item.term}</p>
            {revealed && <p className="mt-4 border-t border-slate-200 pt-4 text-lg leading-snug">{item.definition}</p>}
          </>
        ) : (
          <>
            <p className="label">Use it: {item.term}</p>
            <p className="text-lg leading-snug">{item.applyQuestion}</p>
            {revealed && <p className="mt-4 border-t border-slate-200 pt-4 text-lg leading-snug">{item.applyAnswer}</p>}
          </>
        )}
      </section>

      <div className="mt-auto space-y-2">
        {item.mode === "choice" ? (
          <>
            {item.choices.map((c, i) => {
              const isRight = c === item.term;
              const tone = !answered
                ? "border-slate-300 bg-white hover:border-brand-500"
                : isRight ? "border-emerald-500 bg-emerald-50 text-emerald-900"
                : c === picked ? "border-red-400 bg-red-50 text-red-900"
                : "border-slate-200 bg-white text-slate-400";
              return (
                <button
                  key={c}
                  type="button"
                  disabled={answered}
                  onClick={() => pick(c)}
                  className={`flex min-h-13 w-full items-center gap-3 rounded-xl border px-4 py-3 text-left font-medium ${tone}`}
                >
                  <span className="hidden text-xs text-slate-400 lg:inline">{i + 1}</span>
                  <span className="flex-1">{c}</span>
                  {answered && isRight && <span className="text-sm">Right answer</span>}
                  {answered && !isRight && c === picked && <span className="text-sm">Your answer</span>}
                </button>
              );
            })}
            {save !== "failed" && (
              <button type="button" className={`btn-primary ${BIG} ${answered ? "" : "invisible"}`} disabled={save !== "saved"} onClick={onNext}>
                {save === "saving" ? "Saving…" : "Next"}
              </button>
            )}
          </>
        ) : !revealed ? (
          <button type="button" className={`btn-primary ${BIG}`} onClick={reveal}>
            {item.mode === "flip" ? "Flip" : "Show the answer"}
          </button>
        ) : save !== "failed" ? (
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className={`btn-secondary ${BIG}`} disabled={answered} onClick={() => gradeSelf(false)}>
              {grade === false ? "Saving…" : "Missed it"}
            </button>
            <button type="button" className={`btn-primary ${BIG}`} disabled={answered} onClick={() => gradeSelf(true)}>
              {grade === true ? "Saving…" : "Got it"}
            </button>
          </div>
        ) : null}
        <p className="hidden text-center text-xs text-slate-400 lg:block">
          {item.mode === "choice" ? "Press 1 to 4 to answer, Enter for next" : "Space flips, then 1 for missed it or 2 for got it"}
        </p>
      </div>
    </>
  );
}
