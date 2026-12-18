"use client";

import { useState } from "react";

/** Two-tap confirm (no browser dialogs): first tap arms, second tap submits. */
export function ConfirmButton({
  children,
  message,
  className = "btn-danger",
}: {
  children: React.ReactNode;
  message: string;
  className?: string;
}) {
  const [armed, setArmed] = useState(false);
  if (!armed) {
    return (
      <button type="button" className={className} onClick={() => setArmed(true)}>
        {children}
      </button>
    );
  }
  return (
    <span className="flex flex-wrap items-center justify-end gap-2">
      <span className="text-sm text-red-700">{message}</span>
      <button type="button" className="btn-ghost btn-sm" onClick={() => setArmed(false)}>Cancel</button>
      <button type="submit" className="btn-danger btn-sm">Yes, delete</button>
    </span>
  );
}
