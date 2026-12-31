'use client';

import { ArrowLeftRight, History, LogOut, Radio, ShieldCheck, UserCircle2 } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import { formatInr } from '@/lib/format';

export function Navbar() {
  const pathname = usePathname();
  const { user, socketConnected, logout } = useApp();

  const navItems = [
    { href: '/', label: 'Live Radar', icon: Radio },
    { href: '/history', label: 'Ledger & Savings', icon: History },
  ];

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-blue-700 text-white shadow-sm shadow-emerald-600/20">
              <ArrowLeftRight className="h-4.5 w-4.5" strokeWidth={2.4} />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-[15px] font-bold tracking-tight text-slate-900">CashSwap</span>
                <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-700 border border-emerald-200/70">
                  P2P 1:1
                </span>
              </div>
              <p className="hidden text-[11px] text-slate-500 sm:block">Zero-fee hyperlocal Cash ↔ UPI</p>
            </div>
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                    active
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5">
            <div
              className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium sm:flex ${
                socketConnected
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-amber-200 bg-amber-50 text-amber-700'
              }`}
              title="Real-time WebSocket matching status"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  socketConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                }`}
              />
              {socketConnected ? 'Live Engine' : 'Connecting…'}
            </div>

            {user ? (
              <div className="flex items-center gap-2">
                <Link
                  href="/history"
                  className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-left transition hover:bg-slate-100 sm:flex"
                >
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  <div>
                    <div className="text-xs font-semibold text-slate-900 leading-none">
                      {user.displayName}
                    </div>
                    <div className="mt-0.5 text-[10px] font-mono text-emerald-700 leading-none">
                      Saved {formatInr(user.totalSavedInr)} · ★ {user.ratingAvg.toFixed(1)}
                    </div>
                  </div>
                </Link>
                <button
                  onClick={logout}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                  title="Sign out"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <Link
                href="/auth"
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800"
              >
                <UserCircle2 className="h-4 w-4" />
                Verify Phone
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Mobile bottom tab bar */}
      <div className="fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around border-t border-slate-200 bg-white/95 py-2 backdrop-blur-md md:hidden">
        <Link
          href="/"
          className={`flex flex-col items-center gap-0.5 px-4 py-1 text-[11px] font-medium ${
            pathname === '/' ? 'text-emerald-700' : 'text-slate-500'
          }`}
        >
          <Radio className="h-5 w-5" />
          Radar
        </Link>
        <Link
          href="/history"
          className={`flex flex-col items-center gap-0.5 px-4 py-1 text-[11px] font-medium ${
            pathname === '/history' ? 'text-emerald-700' : 'text-slate-500'
          }`}
        >
          <History className="h-5 w-5" />
          Ledger
        </Link>
        <Link
          href={user ? '/history' : '/auth'}
          className={`flex flex-col items-center gap-0.5 px-4 py-1 text-[11px] font-medium ${
            pathname === '/auth' ? 'text-emerald-700' : 'text-slate-500'
          }`}
        >
          <UserCircle2 className="h-5 w-5" />
          {user ? 'Profile' : 'Sign In'}
        </Link>
      </div>
    </>
  );
}
