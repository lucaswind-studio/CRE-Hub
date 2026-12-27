"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

export function QuickAdd({ className = "" }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const [here, setHere] = useState(""); // page to come back to after adding a training term
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);
  const toggle = () => {
    const { pathname, search } = window.location;
    setHere(pathname === "/training/terms/new" ? "" : pathname + search);
    setOpen((o) => !o);
  };
  const links = [
    { href: "/contacts/new", label: "New contact" },
    { href: "/deals/new?kind=lease", label: "New lease deal" },
    { href: "/deals/new?kind=sale", label: "New sale deal" },
    { href: "/follow-ups/new", label: "New follow-up" },
    { href: `/training/terms/new${here ? `?returnTo=${encodeURIComponent(here)}` : ""}`, label: "New training term" },
  ];
  return (
    <div ref={ref} className={`relative ${className}`}>
      <button type="button" onClick={toggle} className="btn-primary" aria-expanded={open}>
        <span className="text-lg leading-none">+</span> Add
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-48 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
          {links.map((l) => (
            <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="block px-4 py-2.5 text-sm hover:bg-slate-50">
              {l.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
