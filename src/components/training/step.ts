"use client";

import { useEffect, useRef } from "react";

export type SaveState = "idle" | "saving" | "saved" | "failed";

export type AnswerOptions = {
  advance?: boolean; // move on as soon as it's saved instead of waiting for Next
  leftOut?: string[]; // points to list on the finish screen
};

/** What the practice screen gives each question. */
export type StepProps<T> = {
  item: T;
  save: SaveState;
  /** Records the answer once. */
  onAnswer: (correct: boolean, options?: AnswerOptions) => void;
  onNext: () => void;
  /** Runs `fn` unless the screen changed a moment ago, so a double tap can't hit the button that just appeared. */
  tap: (fn: () => void) => void;
};

/** Desktop shortcuts. Return true from the handler when the key was used. */
export function useKeys(onKey: (key: string) => boolean) {
  const handler = useRef(onKey);
  useEffect(() => { handler.current = onKey; });
  useEffect(() => {
    const listen = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      // Leave keys alone while a field, or a menu or link outside the question, has focus.
      const el = document.activeElement;
      if (el && el !== document.body && (el.matches("input, select, textarea") || !el.closest("[data-practice]"))) return;
      if (handler.current(e.key)) e.preventDefault();
    };
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, []);
}

export const BIG = "min-h-13 w-full text-base";
