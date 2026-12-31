'use client';

import {
  ArrowRight,
  Banknote,
  CheckCircle2,
  LocateFixed,
  MapPin,
  Navigation,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
  Trash2,
  Users,
  Zap,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ModeToggle } from '@/components/ModeToggle';
import { SavingsBanner } from '@/components/SavingsBanner';
import { useApp } from '@/context/AppContext';
import { api } from '@/lib/api';
import { formatDistance, formatInr, matchStatusLabel } from '@/lib/format';
import {
  LOCATION_PRESETS,
  type EnrichedMatch,
  type NearbyBoardItem,
  type NearbySwapCandidate,
  type PlatformStats,
  type SafeZone,
  type SwapMode,
} from '@/lib/types';

const SwapMap = dynamic(() => import('@/components/SwapMap'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[400px] w-full items-center justify-center rounded-2xl border border-slate-200 bg-slate-100 text-sm font-medium text-slate-500 sm:h-[460px]">
      Loading hyperlocal OpenStreetMap radar…
    </div>
  ),
});

const AMOUNT_PRESETS = [500, 1000, 2000, 3000, 5000];

export default function HomePage() {
  const router = useRouter();
  const {
    user,
    activeRequest,
    setActiveRequest,
    dailyUsedInr,
    setDailyUsedInr,
    location,
    setLocationPreset,
    useLiveGps,
    boardTick,
    pushToast,
  } = useApp();

  const [mode, setMode] = useState<SwapMode>('CASH_TO_UPI');
  const [amountInr, setAmountInr] = useState<number>(2000);
  const [radiusM, setRadiusM] = useState<number>(1000);
  const [upiId, setUpiId] = useState<string>('');
  const [note, setNote] = useState<string>('');
  const [board, setBoard] = useState<NearbyBoardItem[]>([]);
  const [candidates, setCandidates] = useState<NearbySwapCandidate[]>([]);
  const [safeZones, setSafeZones] = useState<SafeZone[]>([]);
  const [stats, setStats] = useState<PlatformStats | null>(null);
  const [liveMatches, setLiveMatches] = useState<EnrichedMatch[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [matchingId, setMatchingId] = useState<string | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const upiInitializedFor = useRef<string | null>(null);

  useEffect(() => {
    if (user?.id && upiInitializedFor.current !== user.id) {
      setUpiId(user.upiId || '');
      upiInitializedFor.current = user.id;
    } else if (!user) {
      upiInitializedFor.current = null;
    }
  }, [user]);

  const loadRadar = useCallback(async () => {
    try {
      const [nearbyRes, szRes, statsRes] = await Promise.all([
        api.getNearby({
          lat: location.lat,
          lng: location.lng,
          radiusM: Math.max(radiusM, 1500),
          mode,
          amountInr,
        }),
        api.getSafeZones(location.lat, location.lng),
        api.getStats(),
      ]);
      setBoard(nearbyRes.board || []);
      setCandidates(nearbyRes.candidates || []);
      setSafeZones(szRes.safeZones || []);
      setStats(statsRes);

      if (user) {
        const matchesRes = await api.listMatches().catch(() => ({ matches: [] }));
        setLiveMatches(
          matchesRes.matches.filter((m) =>
            ['PENDING_ACCEPTANCE', 'ACCEPTED', 'PIN_VERIFIED', 'UPI_INITIATED'].includes(
              m.match.status
            )
          )
        );
      } else {
        setLiveMatches([]);
      }
    } catch {
      // Backend might still be starting up
    }
  }, [location.lat, location.lng, radiusM, mode, amountInr, user]);

  useEffect(() => {
    void loadRadar();
  }, [loadRadar, boardTick]);

  const handleBroadcastAndMatch = async (autoMatchNearest: boolean) => {
    setErrorMsg(null);
    if (!user) {
      pushToast({
        title: 'Quick phone verification required',
        description: 'Verify with OTP (use preview code or 123456) to match with a nearby peer.',
        tone: 'amber',
      });
      router.push('/auth');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.broadcastSwap({
        mode,
        amountInr,
        latitude: location.lat,
        longitude: location.lng,
        radiusM,
        upiId: mode === 'CASH_TO_UPI' ? upiId.trim() || null : user.upiId || null,
        note: note.trim() || null,
        landmarkLabel: location.label,
        autoMatchNearest,
      });

      setActiveRequest(res.request);
      setDailyUsedInr(res.dailyUsedInr);
      setCandidates(res.candidates);

      if (res.autoMatch) {
        pushToast({
          title: 'Nearest peer matched!',
          description: `Paired with ${res.autoMatch.counterparty.displayName} (${res.autoMatch.match.distanceM}m away) at ₹0 fee.`,
          tone: 'emerald',
        });
        router.push(`/match/${res.autoMatch.match.id}`);
        return;
      }

      pushToast({
        title: `Live broadcast posted for ${formatInr(amountInr)}`,
        description:
          res.candidates.length > 0
            ? `Found ${res.candidates.length} opposite-mode peer(s) within ${formatDistance(radiusM)}.`
            : 'Waiting for the nearest complementary peer to join your radius.',
        tone: 'blue',
      });
      void loadRadar();
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleMatchCandidate = async (candidate: NearbySwapCandidate) => {
    setErrorMsg(null);
    if (!user) {
      router.push('/auth');
      return;
    }

    setMatchingId(candidate.request.id);
    try {
      let myReqId = activeRequest?.status === 'OPEN' ? activeRequest.id : undefined;
      if (!myReqId || activeRequest?.mode === candidate.request.mode) {
        const broadcastRes = await api.broadcastSwap({
          mode: candidate.request.mode === 'CASH_TO_UPI' ? 'UPI_TO_CASH' : 'CASH_TO_UPI',
          amountInr: candidate.request.amountInr,
          latitude: location.lat,
          longitude: location.lng,
          radiusM: Math.max(radiusM, candidate.distanceM + 200),
          upiId: upiId.trim() || user.upiId || null,
          landmarkLabel: location.label,
        });
        myReqId = broadcastRes.request.id;
        setActiveRequest(broadcastRes.request);
        setDailyUsedInr(broadcastRes.dailyUsedInr);
      }

      const match = await api.createMatch(myReqId, candidate.request.id);
      pushToast({
        title: `Handshake started with ${candidate.peer.displayName}`,
        description: `Meet at ${match.match.safeZone.name} · 4-digit PIN ready.`,
        tone: 'emerald',
      });
      router.push(`/match/${match.match.id}`);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setMatchingId(null);
    }
  };

  const handleCancelActive = async () => {
    if (!activeRequest) return;
    try {
      await api.cancelSwap(activeRequest.id);
      setActiveRequest(null);
      pushToast({ title: 'Active broadcast cancelled', tone: 'blue' });
      void loadRadar();
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  };

  const handleGps = async () => {
    setGpsLoading(true);
    await useLiveGps();
    setGpsLoading(false);
  };

  const dailyLimit = user?.dailyLimitInr || 5000;
  const remainingToday = Math.max(0, dailyLimit - dailyUsedInr);

  return (
    <div className="space-y-6">
      {/* Compact Hero Value Header */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-800">
              <Sparkles className="h-3.5 w-3.5" />
              Zero Commission · Exact 1:1 Parity · Never Holds Funds
            </div>
            <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              Swap cash & UPI with the{' '}
              <span className="bg-gradient-to-r from-emerald-600 to-blue-600 bg-clip-text text-transparent">
                nearest peer
              </span>{' '}
              at ₹0 fee.
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Skip the 1% shopkeeper cash-conversion cut (keep the full ₹2,000 instead of ₹1,980) and
              neutralize hidden merchant MDR price markups through verified 4-digit PIN handshakes at
              public safe zones.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2.5 sm:gap-3 lg:shrink-0">
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50 px-3.5 py-3 text-center">
              <div className="font-mono text-lg font-extrabold text-emerald-700">₹0</div>
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Platform Fee
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50 px-3.5 py-3 text-center">
              <div className="font-mono text-lg font-extrabold text-slate-900">
                {stats ? stats.activeOpenRequests : '—'}
              </div>
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Live Peers
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50 px-3.5 py-3 text-center">
              <div className="font-mono text-lg font-extrabold text-blue-700">
                {stats ? formatInr(stats.totalSavedInr) : '₹0'}
              </div>
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Fees Saved
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Persistent Active Match Alert Banner (for incoming or ongoing handshakes) */}
      {liveMatches.length > 0 && (
        <section className="space-y-2">
          {liveMatches.slice(0, 2).map((lm) => {
            const badge = matchStatusLabel(lm.match.status);
            return (
              <Link
                key={lm.match.id}
                href={`/match/${lm.match.id}`}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-emerald-300 bg-gradient-to-r from-emerald-50 via-white to-blue-50 px-5 py-3.5 shadow-sm transition hover:border-emerald-500 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                    <span className="text-xs font-extrabold uppercase tracking-wide text-emerald-800">
                      Active 1:1 Handshake
                    </span>
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${badge.tone}`}>
                      {badge.text}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-bold text-slate-900">
                    {formatInr(lm.match.amountInr)} with {lm.counterparty.displayName}{' '}
                    <span className="text-xs font-medium text-slate-600">
                      · {lm.match.safeZone.name} ({formatDistance(lm.match.distanceM)})
                    </span>
                  </p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white">
                  Open Handshake Room
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </Link>
            );
          })}
        </section>
      )}

      {/* Main Split Workspace: Swap Composer + Live Geo Radar */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* LEFT: Broadcast & Match Composer */}
        <section className="space-y-4 lg:col-span-5">
          <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Create 1:1 Swap Request</h2>
              <span className="font-mono text-[11px] font-semibold text-slate-500">
                Daily left: {formatInr(remainingToday)}
              </span>
            </div>

            <div className="mt-4">
              <ModeToggle value={mode} onChange={setMode} />
            </div>

            {/* Amount Picker */}
            <div className="mt-4">
              <label className="text-xs font-semibold text-slate-700">Exact Exchange Amount (INR)</label>
              <div className="mt-1.5 flex items-center rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 focus-within:border-emerald-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-emerald-100">
                <span className="font-mono text-xl font-bold text-slate-400">₹</span>
                <input
                  type="number"
                  min={100}
                  max={5000}
                  step={100}
                  value={amountInr}
                  onChange={(e) => setAmountInr(Math.min(5000, Math.max(0, Number(e.target.value))))}
                  className="ml-1.5 w-full bg-transparent font-mono text-2xl font-extrabold text-slate-900 outline-none"
                />
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {AMOUNT_PRESETS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setAmountInr(amt)}
                    className={`rounded-lg border px-2.5 py-1 font-mono text-xs font-semibold transition ${
                      amountInr === amt
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {formatInr(amt)}
                  </button>
                ))}
              </div>
            </div>

            {/* Walking Radius */}
            <div className="mt-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">Walking Search Radius</span>
                <span className="font-mono font-bold text-emerald-700">{formatDistance(radiusM)}</span>
              </div>
              <input
                type="range"
                min={200}
                max={2000}
                step={100}
                value={radiusM}
                onChange={(e) => setRadiusM(Number(e.target.value))}
                className="mt-1.5 h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-emerald-600"
              />
              <div className="mt-1 flex justify-between text-[10px] font-medium text-slate-400">
                <span>200m</span>
                <span>1km</span>
                <span>2km</span>
              </div>
            </div>

            {/* Optional UPI ID when receiving UPI */}
            {mode === 'CASH_TO_UPI' && (
              <div className="mt-4">
                <label className="text-xs font-semibold text-slate-700">
                  Your Receiving UPI ID <span className="font-normal text-slate-400">(for 1-tap peer transfer)</span>
                </label>
                <input
                  type="text"
                  placeholder="yourname@okaxis"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-100"
                />
              </div>
            )}

            <div className="mt-3">
              <input
                type="text"
                placeholder="Optional note (e.g. crisp ₹500 notes ready near gate)"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
              />
            </div>

            {errorMsg && (
              <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                {errorMsg}
              </div>
            )}

            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                disabled={submitting || amountInr < 100}
                onClick={() => handleBroadcastAndMatch(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-3 text-xs font-bold text-white shadow-sm shadow-emerald-600/20 transition hover:bg-emerald-700 disabled:opacity-50"
              >
                <Zap className="h-4 w-4" />
                {submitting ? 'Matching…' : 'Instant Nearest Match'}
              </button>
              <button
                type="button"
                disabled={submitting || amountInr < 100}
                onClick={() => handleBroadcastAndMatch(false)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-3 text-xs font-bold text-slate-800 transition hover:bg-slate-50 disabled:opacity-50"
              >
                Broadcast Only
              </button>
            </div>

            {activeRequest && (
              <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs">
                <div className="min-w-0">
                  <div className="font-bold text-blue-900">
                    Active Broadcast: {formatInr(activeRequest.amountInr)} (
                    {activeRequest.mode === 'CASH_TO_UPI' ? 'Give Cash' : 'Give UPI'})
                  </div>
                  <div className="truncate text-[11px] text-blue-700">
                    GeoHash: <span className="font-mono">{activeRequest.geohash}</span> · Waiting for peers
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCancelActive}
                  className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Cancel
                </button>
              </div>
            )}
          </div>

          <SavingsBanner amountInr={Math.max(100, amountInr)} />
        </section>

        {/* RIGHT: Live Geo Radar Map & Ranked Opposite-Mode Peers */}
        <section className="space-y-4 lg:col-span-7">
          {/* Location Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-xs">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
                <MapPin className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                  {location.source === 'GPS' ? 'Live GPS Location' : 'Simulated Area'}
                </div>
                <div className="truncate text-xs font-bold text-slate-900">{location.label}</div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleGps}
                disabled={gpsLoading}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-emerald-700"
              >
                <LocateFixed className="h-3.5 w-3.5" />
                {gpsLoading ? 'Locating…' : 'Use GPS'}
              </button>
              <select
                aria-label="Simulate market or campus location"
                value={
                  LOCATION_PRESETS.find((p) => location.label.startsWith(p.label))?.id || ''
                }
                onChange={(e) => e.target.value && setLocationPreset(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 outline-none"
              >
                <option value="" disabled>
                  Preset area…
                </option>
                {LOCATION_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label} ({p.city})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <SwapMap
            center={{ lat: location.lat, lng: location.lng }}
            radiusM={radiusM}
            peers={board}
            safeZones={safeZones}
          />

          {/* Ranked Opposite-Mode Candidates */}
          <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-emerald-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Nearest Matching Peers ({candidates.length})
                </h3>
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                Showing {mode === 'CASH_TO_UPI' ? 'Has UPI → Needs Cash' : 'Has Cash → Needs UPI'}
              </span>
            </div>

            {candidates.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center">
                <p className="text-sm font-semibold text-slate-700">
                  No opposite-mode peers within {formatDistance(radiusM)} right now.
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Try widening your walking radius, switching mode, or opening a second browser tab to test
                  real-time matching.
                </p>
              </div>
            ) : (
              <div className="mt-3 space-y-2.5">
                {candidates.map((c, idx) => {
                  const isPeerCash = c.request.mode === 'CASH_TO_UPI';
                  return (
                    <div
                      key={c.request.id}
                      className={`flex flex-col justify-between gap-3 rounded-2xl border p-3.5 transition sm:flex-row sm:items-center ${
                        idx === 0
                          ? 'border-emerald-200 bg-emerald-50/40'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {idx === 0 && (
                            <span className="rounded-md bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                              Nearest Match
                            </span>
                          )}
                          <span
                            className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                              isPeerCash
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-blue-100 text-blue-800'
                            }`}
                          >
                            {isPeerCash ? (
                              <Banknote className="h-3 w-3" />
                            ) : (
                              <Smartphone className="h-3 w-3" />
                            )}
                            {isPeerCash ? 'Has Cash' : 'Has UPI'}
                          </span>
                          {c.exactAmountMatch && (
                            <span className="inline-flex items-center gap-0.5 rounded-md bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-white">
                              <CheckCircle2 className="h-2.5 w-2.5 text-emerald-400" />
                              Exact 1:1
                            </span>
                          )}
                          {c.peer.isSimulated && (
                            <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                              Demo Peer
                            </span>
                          )}
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-baseline gap-2">
                          <span className="text-sm font-bold text-slate-900">
                            {c.peer.displayName}
                          </span>
                          <span className="font-mono text-sm font-extrabold text-slate-900">
                            {formatInr(c.request.amountInr)}
                          </span>
                          <span className="inline-flex items-center gap-0.5 text-xs font-medium text-amber-600">
                            <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                            {c.peer.ratingAvg.toFixed(1)}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            ({c.peer.completedSwaps} swaps)
                          </span>
                        </div>

                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                          <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                            <Navigation className="h-3 w-3 text-emerald-600" />
                            {formatDistance(c.distanceM)} · ~{c.walkingMinutes} min walk
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <ShieldCheck className="h-3 w-3 text-slate-400" />
                            {c.suggestedSafeZone.name}
                          </span>
                          <span className="font-mono font-semibold text-emerald-700">
                            Score {c.matchScore}/100
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={matchingId === c.request.id}
                        onClick={() => handleMatchCandidate(c)}
                        className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                      >
                        {matchingId === c.request.id ? 'Connecting…' : 'Match 1:1'}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* 4-Step Synopsis Methodology Strip */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            step: '01',
            title: 'Broadcast Mode & GPS',
            desc: 'Choose Give Cash / Get UPI or Give UPI / Get Cash with exact amount and GeoHash location.',
          },
          {
            step: '02',
            title: 'Nearest-Peer Match',
            desc: 'Matching engine pairs the two closest complementary peers by walking distance and trust score.',
          },
          {
            step: '03',
            title: 'Safe Zone & 4-Digit PIN',
            desc: 'Meet at a public landmark, chat ephemerally, and verify the unique 4-digit session PIN.',
          },
          {
            step: '04',
            title: 'Simultaneous 1:1 Swap',
            desc: 'Hand over cash, pay exact UPI via deep link + UTR, and both tap Confirm Received at ₹0 fee.',
          },
        ].map((item) => (
          <div
            key={item.step}
            className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs"
          >
            <div className="font-mono text-xs font-extrabold text-emerald-600">{item.step}</div>
            <h4 className="mt-1 text-sm font-bold text-slate-900">{item.title}</h4>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.desc}</p>
          </div>
        ))}
      </section>

      {!user && (
        <div className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-900 px-5 py-4 text-white sm:flex-row">
          <div>
            <p className="text-sm font-bold">Ready to test live P2P matching?</p>
            <p className="text-xs text-slate-300">
              Verify any phone number in dev mode (or open two tabs with two different phones) to test real-time Socket.IO swaps.
            </p>
          </div>
          <Link
            href="/auth"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-emerald-400"
          >
            Verify Phone OTP
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}
    </div>
  );
}
