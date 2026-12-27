"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { finishSession, recordAnswer } from "@/app/(app)/training/actions";
import { todayISO } from "@/lib/format";
import { shuffle } from "@/lib/training";
import type { MissedNote, PracticeItem } from "@/lib/training-data";
import { CardStep } from "./CardStep";
import { DrillStep } from "./DrillStep";
import { ScenarioStep } from "./ScenarioStep";
import { BIG, useKeys, type AnswerOptions, type SaveState } from "./step";

type Answer = AnswerOptions & { clientId: string; correct: boolean };
type MissedItem = { item: PracticeItem | MissedNote; leftOut?: string[] };
type Queued = PracticeItem & { repeat?: boolean };

/** Set for the daily session only: what was already answered today, before this page opened. */
export type DailyStart = { today: string; answered: number; right: number; missed: (PracticeItem | MissedNote)[]; streak: number };

/** Daily answers saved since this tab loaded, as "date item". Lets a page restored by the Back button notice it's out of date. */
const savedInTab = new Set<string>();

const SAVE_TIMEOUT_MS = 12_000;
const TAP_GUARD_MS = 350;

function newClientId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Runs a queue of questions one at a time and saves each answer as it's given. */
export function PracticeSession({ title, initialItems, daily }: { title: string; initialItems: PracticeItem[]; daily?: DailyStart }) {
  // Held from the first load, so nothing the server refreshes can reshuffle the questions mid-practice.
  const [start] = useState(daily);
  const [items, setItems] = useState<Queued[]>(() => {
    // Cards missed before a break still get their repeat, unless the session was already over.
    const repeats = initialItems.length ? (daily?.missed ?? []).filter((m) => m.kind === "card") : [];
    return [...initialItems, ...repeats.map((m) => ({ ...m, repeat: true }))];
  });
  const [scored] = useState(initialItems.length);
  const [outdated] = useState(() => !!daily && initialItems.some((i) => savedInTab.has(`${daily.today} ${i.itemKey}`)));
  const [streak, setStreak] = useState<number | null>(daily?.streak ?? null);
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [save, setSave] = useState<SaveState>("idle");
  const [right, setRight] = useState(0);
  const [missed, setMissed] = useState<MissedItem[]>([]);
  const [stopped, setStopped] = useState(false);

  const busy = useRef(false);
  const lastChange = useRef(0);

  useEffect(() => {
    if (!start) return;
    if (outdated) {
      window.location.reload();
      return;
    }
    // A phone can bring yesterday's tab back to life. Start today's session instead.
    const check = () => {
      if (document.visibilityState === "visible" && !busy.current && todayISO() !== start.today) window.location.reload();
    };
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, [start, outdated]);

  const item = stopped ? undefined : items[index];

  function tap(fn: () => void) {
    if (performance.now() - lastChange.current < TAP_GUARD_MS) return;
    lastChange.current = performance.now();
    fn();
  }

  function next() {
    lastChange.current = performance.now();
    if (start && index + 1 >= items.length) {
      setStreak(null);
      finishSession().then((r) => setStreak(r.streak), () => {}); // the answers are saved; only the streak line would be missing
    }
    setIndex((i) => i + 1);
    setAnswer(null);
    setSave("idle");
    window.scrollTo(0, 0);
  }

  async function submit(a: Answer) {
    if (!item || busy.current) return;
    setAnswer(a);
    if (item.repeat) {
      if (a.advance) next();
      else setSave("saved");
      return;
    }
    busy.current = true;
    setSave("saving");
    let ok = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), SAVE_TIMEOUT_MS);
      });
      ok = (await Promise.race([
        recordAnswer({ clientId: a.clientId, itemKey: item.itemKey, mode: start ? "daily" : "practice", correct: a.correct }),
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
    if (start) savedInTab.add(`${start.today} ${item.itemKey}`);
    if (a.correct) setRight((n) => n + 1);
    else {
      setMissed((m) => [...m, { item, leftOut: a.leftOut }]);
      if (start && item.kind === "card") {
        setItems((q) => [...q, { ...item, choices: shuffle(item.choices, Math.random), repeat: true }]);
      }
    }
    if (a.advance) next();
    else setSave("saved");
  }

  const retry = () => {
    if (answer) submit(answer); // same clientId, so it can't be counted twice
  };

  useKeys((key) => {
    if (save !== "failed" || key !== "Enter") return false;
    retry();
    return true;
  });

  if (outdated) return <p className="muted text-center">Loading…</p>;

  const before = start ?? { answered: 0, right: 0, missed: [] };
  if (!item) {
    return (
      <Finish
        title={title}
        right={before.right + right}
        answered={before.answered + right + missed.length}
        missed={[...before.missed.map((m) => ({ item: m })), ...missed]}
        daily={!!start}
        streak={streak}
      />
    );
  }
  const position = before.answered + index + 1;
  const total = before.answered + scored;

  const step = {
    save,
    tap,
    onAnswer: (correct: boolean, options?: AnswerOptions) => { submit({ ...options, clientId: newClientId(), correct }); },
    onNext: () => tap(() => { if (save === "saved") next(); }),
  };

  return (
    <div data-practice className="mx-auto flex min-h-[calc(100dvh-12rem)] max-w-xl flex-col gap-4 lg:min-h-[32rem]">
      <div>
        <div className="flex items-center justify-between gap-3 text-sm text-slate-500">
          <span className="truncate">{title}</span>
          <span className="flex shrink-0 items-center gap-1 tabular-nums">
            {item.repeat ? `Repeat ${index - scored + 1} of ${items.length - scored}` : `${position} of ${total}`}
            {start ? (
              <Link href="/training" className="btn-ghost btn-sm">Exit</Link>
            ) : (
              <button type="button" className="btn-ghost btn-sm" disabled={save === "saving"} onClick={() => setStopped(true)}>Finish</button>
            )}
          </span>
        </div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-200">
          <div className="h-full bg-brand-600 transition-[width]" style={{ width: `${Math.min(1, (position - 1) / total) * 100}%` }} />
        </div>
        {item.repeat && <p className="mt-2 text-sm text-slate-600">One more try at a card you missed. This one isn&apos;t scored.</p>}
      </div>

      {/* The key gives every question a clean start, even when the same drill comes up twice. */}
      {item.kind === "card" && <CardStep key={index} item={item} {...step} />}
      {item.kind === "drill" && <DrillStep key={index} item={item} {...step} />}
      {item.kind === "scenario" && <ScenarioStep key={index} item={item} {...step} />}

      {save === "failed" && answer && (
        <div role="alert" className="flag-bad rounded-xl border p-3 text-sm">
          <p>Your answer ({answer.correct ? "right" : "missed"}) didn&apos;t save. Check your signal and try again. If it keeps failing, reload the page.</p>
          <button type="button" className={`btn-primary mt-2 ${BIG}`} onClick={retry}>Retry</button>
        </div>
      )}
    </div>
  );
}

function Finish({ title, right, answered, missed, daily, streak }: {
  title: string;
  right: number;
  answered: number;
  missed: MissedItem[];
  daily: boolean;
  streak: number | null;
}) {
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <section className="card card-pad text-center">
        <p className="muted">{title}</p>
        <h1 className="mt-1 text-3xl font-semibold tabular-nums">{answered ? `${right} of ${answered} right` : "Nothing answered"}</h1>
        {daily && (
          <p className="mt-1 min-h-6 text-slate-600" aria-live="polite">
            {streak == null ? "" : streak === 0 ? "Done for today." : `Done for today. ${streak}-day streak.`}
          </p>
        )}
        <div className="mt-4 flex justify-center gap-2">
          {daily ? (
            <Link href="/training#practice" className="btn-primary">Keep practicing</Link>
          ) : (
            <>
              <Link href="/training" className="btn-secondary">Back to Training</Link>
              <button type="button" className="btn-primary" onClick={() => window.location.reload()}>Practice again</button>
            </>
          )}
        </div>
      </section>
      {missed.length > 0 && (
        <section className="card card-pad">
          <h2 className="h2">What you missed</h2>
          <ul className="mt-1 divide-y divide-slate-100">
            {missed.map((m, i) => <li key={i} className="py-3 text-sm"><Missed {...m} /></li>)}
          </ul>
        </section>
      )}
    </div>
  );
}

function Missed({ item, leftOut }: MissedItem) {
  if (item.kind === "note") {
    return (
      <>
        <div className="font-medium">{item.title}</div>
        <div className="text-slate-600">Common miss: {item.detail}</div>
      </>
    );
  }
  if (item.kind === "scenario") {
    const { scenario } = item;
    return (
      <>
        <div className="font-medium">&ldquo;{scenario.line}&rdquo;</div>
        {!!leftOut?.length && <div className="text-red-700">Left out: {leftOut.join(" · ")}</div>}
        <div className="mt-1 text-slate-600">{scenario.strong}</div>
      </>
    );
  }
  if (item.kind === "drill") {
    const { drill } = item;
    return (
      <>
        <div className="font-medium">{drill.question}</div>
        <div className="text-slate-600">{drill.inputs.map((i) => `${i.label}: ${i.value}`).join(" · ")}</div>
        <div className="mt-1 font-medium text-slate-800">{drill.answerText}</div>
        <div className="text-slate-600">Common miss: {drill.miss}</div>
      </>
    );
  }
  return (
    <>
      <div className="font-medium">{item.term}</div>
      <div className="text-slate-600">{item.definition}</div>
      {item.mode === "apply" && (
        <div className="mt-2 text-slate-600">
          <div>{item.applyQuestion}</div>
          <div className="font-medium text-slate-800">{item.applyAnswer}</div>
        </div>
      )}
    </>
  );
}
