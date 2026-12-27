"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const I = {
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  users: "M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6m13 9v-1a4 4 0 0 0-3-3.87M16 4.13a3 3 0 0 1 0 5.74",
  key: "M15 7a4 4 0 1 1-3.9 4.9L3 20v-3h2v-2h2l2.1-2.1A4 4 0 0 1 15 7",
  building: "M4 21V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v16m0-10h4a1 1 0 0 1 1 1v9M2 21h20M8 8h3m-3 4h3m-3 4h3",
  bell: "M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9m4.3 13a2 2 0 0 0 3.4 0",
  calc: "M5 3h14a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1m3 4h8M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01",
  cap: "M2 9.5 12 5l10 4.5L12 14zM6 11.5V16c0 1.4 2.7 3 6 3s6-1.6 6-3v-4.5M22 9.5V15",
  gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6m7.4-3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-2-1.2L14.5 3h-5l-.4 2.6a7.6 7.6 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 2 1.2l.4 2.6h5l.4-2.6a7.6 7.6 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2",
};

export function Icon({ d, className = "h-5 w-5" }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={d} />
    </svg>
  );
}

const items = [
  { href: "/", label: "Home", icon: I.home, mobile: true },
  { href: "/contacts", label: "Contacts", icon: I.users, mobile: true },
  { href: "/deals/lease", label: "Leasing", icon: I.key, mobile: true },
  { href: "/deals/sale", label: "Sales", icon: I.building, mobile: true },
  { href: "/follow-ups", label: "Follow-ups", icon: I.bell, mobile: true },
  { href: "/analyze", label: "Analyzer", icon: I.calc, mobile: false },
  { href: "/training", label: "Training", icon: I.cap, mobile: false },
  { href: "/settings", label: "Settings", icon: I.gear, mobile: false },
];

function isActive(path: string, href: string) {
  return href === "/" ? path === "/" : path === href || path.startsWith(href + "/");
}

export function SideNav() {
  const path = usePathname();
  return (
    <nav className="space-y-1">
      {items.map((it) => (
        <Link
          key={it.href}
          href={it.href}
          className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${
            isActive(path, it.href) ? "bg-brand-50 text-brand-700" : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Icon d={it.icon} />
          {it.label}
        </Link>
      ))}
    </nav>
  );
}

export function BottomNav() {
  const path = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
      <div className="grid grid-cols-5">
        {items.filter((i) => i.mobile).map((it) => (
          <Link
            key={it.href}
            href={it.href}
            className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${
              isActive(path, it.href) ? "text-brand-600" : "text-slate-500"
            }`}
          >
            <Icon d={it.icon} />
            {it.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}

/** Phone header: the pages that don't fit in the bottom bar. Lives here because a server component can't read `I`. */
export function HeaderNav() {
  const path = usePathname();
  return items.filter((i) => !i.mobile).map((it) => (
    <Link
      key={it.href}
      href={it.href}
      aria-label={it.label}
      className={`btn-ghost px-2 ${isActive(path, it.href) ? "text-brand-600" : ""}`}
    >
      <Icon d={it.icon} />
    </Link>
  ));
}
