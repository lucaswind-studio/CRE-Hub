"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { recordAnswer } from "@/app/(app)/training/actions";
import type { CardItem } from "@/lib/training-data";

type Answer = { clientId: string; correct: boolean; picked: string | null };
type Save = "idle" | "saving" | "saved" | "failed";

const SAVE_TIMEOUT_MS = 12_000;
/** Ignore taps this soon after the screen changes, so a double tap can't hit the next button that appears. */
const TAP_GUARD_MS = 350;

function newClientId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function CardPractice({ title, initialItems }: { title: string; initialItems: CardItem[] }) {
  // Held from the first load, so nothing the server refreshes can reshuffle the cards mid-practice.
  const [items] = useState(initialItems);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [save, setSave] = useState<Save>("idle");
  const [right, setRight] = useState(0);
  const [missed, setMissed] = useState<CardItem[]>([]);
  const [stopped, setStopped] = useState(false);

  const root = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  const lastChange = useRef(0);

  const answered = right + missed.length;
  const finished = stopped || index >= items.length;
  const item = finished ? null : items[index];

  const tooSoon = () => performance.now() - lastChange.current < TAP_GUARD_MS;
  const changed = () => { lastChange.current = performance.now(); };

  function next() {
    changed();
    setIndex((i) => i + 1);
    setRevealed(false);
    setAnswer(null);
    setSave("idle");
  }

  async function submit(a: Answer) {
    if (!item || busy.current) return;
    busy.current = true;
    changed();
    setAnswer(a);
    setSave("saving");
    let ok = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), SAVE_TIMEOUT_MS);
      });
      ok = (await Promise.race([
        recordAnswer({ clientId: a.clientId, itemKey: item.itemKey, mode: "practice", correct: a.correct }),
        timeout,
      ])).ok;
    } catch {
      ok = false; // offline, timed out or server error: stay here and offer Retry
    } finally {
      clearTimeout(timer);
      busy.current = false;
    }
    if (!ok) {
      setSave("failed");
      return;
    }
    if (a.correct) setRight((n) => n + 1);
    else setMissed((m) => [...m, item]);
    // Self-graded cards already showed the answer, so go straight on. Multiple choice waits for Next.
    if (item.mode === "choice") setSave("saved");
    else next();
  }

  const pick = (choice: string) => {
    if (answer || tooSoon()) return;
    submit({ clientId: newClientId(), correct: choice === item!.term, picked: choice });
  };
  const grade = (correct: boolean) => {
    if (answer || tooSoon()) return;
    submit({ clientId: newClientId(), correct, picked: null });
  };
  const reveal = () => {
    if (revealed || tooSoon()) return;
    changed();
    setRevealed(true);
  };
  const goNext = () => {
    if (save !== "saved" || tooSoon()) return;
    next();
  };
  const retry = () => {
    if (answer) submit(answer); // same clientId, so it can't be counted twice
  };

  function onKey(e: KeyboardEvent) {
    if (!item || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    // Leave keys alone when a menu or nav link outside the card has focus.
    const el = document.activeElement;
    if (el && el !== document.body && !root.current?.contains(el)) return;
    const n = Number(e.key);
    if (save === "failed") {
      if (e.key !== "Enter") return;
      retry();
    } else if (item.mode === "choice") {
      if (!answer && n >= 1 && n <= item.choices.length) pick(item.choices[n - 1]);
      else if (answer && e.key === "Enter") goNext();
      else return;
    } else if (!revealed) {
      if (e.key !== " " && e.key !== "Enter") return;
      reveal();
    } else if (n === 1 || n === 2) grade(n === 2);
    else return;
    e.preventDefault();
  }
  const keyHandler = useRef(onKey);
  useEffect(() => { keyHandler.current = onKey; });
  useEffect(() => {
    const listen = (e: KeyboardEvent) => keyHandler.current(e);
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, []);

  if (!item) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <section className="card card-pad text-center">
          <p className="muted">{title}</p>
          <h1 className="mt-1 text-3xl font-semibold tabular-nums">{answered ? `${right} of ${answered} right` : "No cards answered"}</h1>
          <div className="mt-4 flex justify-center gap-2">
            <Link href="/training" className="btn-secondary">Back to Training</Link>
            <button type="button" className="btn-primary" onClick={() => window.location.reload()}>Practice again</button>
          </div>
        </section>
        {missed.length > 0 && (
          <section className="card card-pad">
            <h2 className="h2">What you missed</h2>
            <ul className="mt-1 divide-y divide-slate-100">
              {missed.map((m) => (
                <li key={m.itemKey} className="py-3 text-sm">
                  <div className="font-medium">{m.term}</div>
                  <div className="text-slate-600">{m.definition}</div>
                  {m.mode === "apply" && (
                    <div className="mt-2 text-slate-600">
                      <div>{m.applyQuestion}</div>
                      <div className="font-medium text-slate-800">{m.applyAnswer}</div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    );
  }

  return (
    <div ref={root} className="mx-auto flex min-h-[calc(100dvh-12rem)] max-w-xl flex-col gap-4 lg:min-h-[32rem]">
      <div>
        <div className="flex items-center justify-between gap-3 text-sm text-slate-500">
          <span className="truncate">{title}</span>
          <span className="flex shrink-0 items-center gap-1 tabular-nums">
            {index + 1} of {items.length}
            <button type="button" className="btn-ghost btn-sm" disabled={save === "saving"} onClick={() => setStopped(true)}>Finish</button>
          </span>
        </div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-200">
          <div className="h-full bg-brand-600 transition-[width]" style={{ width: `${(index / items.length) * 100}%` }} />
        </div>
      </div>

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
              const tone = !answer
                ? "border-slate-300 bg-white hover:border-brand-500"
                : isRight ? "border-emerald-500 bg-emerald-50 text-emerald-900"
                : c === answer.picked ? "border-red-400 bg-red-50 text-red-900"
                : "border-slate-200 bg-white text-slate-400";
              return (
                <button
                  key={c}
                  type="button"
                  disabled={!!answer}
                  onClick={() => pick(c)}
                  className={`flex min-h-13 w-full items-center gap-3 rounded-xl border px-4 py-3 text-left font-medium ${tone}`}
                >
                  <span className="hidden text-xs text-slate-400 lg:inline">{i + 1}</span>
                  <span className="flex-1">{c}</span>
                  {answer && isRight && <span className="text-sm">Right answer</span>}
                  {answer && !isRight && c === answer.picked && <span className="text-sm">Your answer</span>}
                </button>
              );
            })}
            {save !== "failed" && (
              <button type="button" className={`btn-primary min-h-13 w-full text-base ${answer ? "" : "invisible"}`} disabled={save !== "saved"} onClick={goNext}>
                {save === "saving" ? "Saving…" : "Next"}
              </button>
            )}
          </>
        ) : !revealed ? (
          <button type="button" className="btn-primary min-h-13 w-full text-base" onClick={reveal}>
            {item.mode === "flip" ? "Flip" : "Show the answer"}
          </button>
        ) : save !== "failed" ? (
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="btn-secondary min-h-13 text-base" disabled={!!answer} onClick={() => grade(false)}>
              {answer && !answer.correct ? "Saving…" : "Missed it"}
            </button>
            <button type="button" className="btn-primary min-h-13 text-base" disabled={!!answer} onClick={() => grade(true)}>
              {answer?.correct ? "Saving…" : "Got it"}
            </button>
          </div>
        ) : null}

        {save === "failed" && answer && (
          <div role="alert" className="flag-bad rounded-xl border p-3 text-sm">
            <p>Your answer ({answer.correct ? "right" : "missed"}) didn&apos;t save. Check your signal and try again. If it keeps failing, reload the page.</p>
            <button type="button" className="btn-primary mt-2 min-h-13 w-full text-base" onClick={retry}>Retry</button>
          </div>
        )}
        <p className="hidden text-center text-xs text-slate-400 lg:block">
          {item.mode === "choice" ? "Press 1 to 4 to answer, Enter for next" : "Space flips, then 1 for missed it or 2 for got it"}
        </p>
      </div>
    </div>
  );
}
