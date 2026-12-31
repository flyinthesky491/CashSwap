'use client';

import { ArrowRight, CheckCircle2, ShieldCheck, Sparkles, Star, Wallet } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { api } from '@/lib/api';
import { formatDistance, formatInr, formatTimeAgo, matchStatusLabel } from '@/lib/format';
import type { EnrichedMatch } from '@/lib/types';

export default function HistoryPage() {
  const { user, dailyUsedInr, refreshMe, pushToast } = useApp();
  const [matches, setMatches] = useState<EnrichedMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [displayName, setDisplayName] = useState('');
  const [upiId, setUpiId] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    setDisplayName(user.displayName);
    setUpiId(user.upiId || '');
    api
      .listMatches()
      .then((res) => setMatches(res.matches))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.updateMe({ displayName, upiId: upiId.trim() || null });
      await refreshMe();
      pushToast({ title: 'Profile updated', tone: 'emerald' });
    } catch (err) {
      pushToast({ title: (err as Error).message, tone: 'rose' });
    } finally {
      setSaving(false);
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xs">
        <Wallet className="mx-auto h-8 w-8 text-emerald-600" />
        <h1 className="mt-3 text-lg font-extrabold text-slate-900">Your Exchange Ledger & Savings</h1>
        <p className="mt-1 text-xs text-slate-600">
          Verify your phone number to track completed 1:1 swaps, commission saved, and daily caps.
        </p>
        <Link
          href="/auth"
          className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white"
        >
          Verify Phone OTP
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    );
  }

  const capPct = Math.min(100, Math.round((dailyUsedInr / Math.max(1, user.dailyLimitInr)) * 100));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Exchange Ledger & Trust Profile
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            Every completed 1:1 Cash ↔ UPI swap is recorded with ₹0 platform commission.
          </p>
        </div>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
        >
          New 1:1 Swap
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-emerald-700">
            <Sparkles className="h-3.5 w-3.5" />
            Commission Saved
          </div>
          <div className="mt-1 font-mono text-2xl font-extrabold text-emerald-950">
            {formatInr(user.totalSavedInr)}
          </div>
          <div className="text-[11px] text-emerald-800">vs 1% informal shopkeeper fees</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-[11px] font-bold uppercase text-slate-500">Total Volume Swapped</div>
          <div className="mt-1 font-mono text-2xl font-extrabold text-slate-900">
            {formatInr(user.totalVolumeInr)}
          </div>
          <div className="text-[11px] text-slate-500">{user.completedSwaps} completed exchanges</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-[11px] font-bold uppercase text-slate-500">Reliability Rating</div>
          <div className="mt-1 flex items-center gap-1.5 font-mono text-2xl font-extrabold text-slate-900">
            <Star className="h-5 w-5 fill-amber-400 text-amber-400" />
            {user.ratingAvg.toFixed(2)}
          </div>
          <div className="text-[11px] text-slate-500">{user.ratingCount} peer rating(s)</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase text-slate-500">
            <span>Daily Safety Cap</span>
            <span className="font-mono text-slate-700">{capPct}%</span>
          </div>
          <div className="mt-1 font-mono text-lg font-extrabold text-slate-900">
            {formatInr(dailyUsedInr)}{' '}
            <span className="text-xs font-medium text-slate-400">
              / {formatInr(user.dailyLimitInr)}
            </span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full ${capPct >= 90 ? 'bg-rose-500' : 'bg-emerald-500'}`}
              style={{ width: `${capPct}%` }}
            />
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Audit Ledger */}
        <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-8">
          <h2 className="text-sm font-bold text-slate-900">Swap Audit History ({matches.length})</h2>
          {loading ? (
            <p className="mt-4 text-xs text-slate-500">Loading history…</p>
          ) : matches.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-600">
              No matches yet. Head to the Live Radar to run your first zero-fee ₹2,000 exchange.
            </div>
          ) : (
            <div className="mt-3 space-y-2.5">
              {matches.map((item) => {
                const badge = matchStatusLabel(item.match.status);
                return (
                  <Link
                    key={item.match.id}
                    href={`/match/${item.match.id}`}
                    className="flex flex-col justify-between gap-2 rounded-2xl border border-slate-200 p-4 transition hover:border-emerald-300 hover:bg-emerald-50/20 sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-base font-extrabold text-slate-900">
                          {formatInr(item.match.amountInr)}
                        </span>
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${badge.tone}`}>
                          {badge.text}
                        </span>
                        {item.match.upiUtr && (
                          <span className="font-mono text-[10px] text-slate-500">
                            UTR {item.match.upiUtr}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-xs text-slate-600">
                        {item.myRole === 'CASH_HOLDER' ? 'Cash → UPI' : 'UPI → Cash'} with{' '}
                        <strong className="text-slate-900">{item.counterparty.displayName}</strong> ·{' '}
                        {formatDistance(item.match.distanceM)} · {item.match.safeZone.name}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 text-right">
                      <div>
                        <div className="font-mono text-xs font-bold text-emerald-700">
                          Saved {formatInr(item.match.estimatedSavedInr)}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {formatTimeAgo(item.match.createdAt)}
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 text-slate-400" />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {/* Profile Settings */}
        <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <h2 className="text-sm font-bold text-slate-900">Verified Peer Profile</h2>
          </div>
          <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-700">
            <CheckCircle2 className="h-3 w-3" />
            {user.phone}
          </div>

          <form onSubmit={handleSaveProfile} className="mt-4 space-y-3">
            <div>
              <label className="text-xs font-semibold text-slate-700">Display Name</label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-emerald-500 focus:bg-white"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Default Receiving UPI ID</label>
              <input
                type="text"
                placeholder="yourname@okaxis"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs outline-none focus:border-emerald-500 focus:bg-white"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save Profile'}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
