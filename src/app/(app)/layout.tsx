import Link from "next/link";
import { BottomNav, HeaderNav, SideNav } from "@/components/Nav";
import { QuickAdd } from "@/components/QuickAdd";
import { logout } from "@/app/login/actions";

export const dynamic = "force-dynamic";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh lg:flex">
      <aside className="hidden w-56 shrink-0 border-r border-slate-200 bg-white p-4 lg:flex lg:flex-col">
        <Link href="/" className="mb-6 px-3 text-lg font-bold tracking-tight text-brand-700">CRE Hub</Link>
        <SideNav />
        <form action={logout} className="mt-auto">
          <button className="btn-ghost w-full justify-start">Sign out</button>
        </form>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-2.5 backdrop-blur lg:hidden">
          <Link href="/" className="text-lg font-bold tracking-tight text-brand-700">CRE Hub</Link>
          <div className="flex items-center gap-1">
            <HeaderNav />
            <QuickAdd />
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 pb-28 pt-4 sm:px-6 lg:pb-10 lg:pt-6">{children}</main>
      </div>
      <BottomNav />
    </div>
  );
}
