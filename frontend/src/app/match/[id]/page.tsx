'use client';

import {
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  MessageSquare,
  Send,
  ShieldCheck,
  Star,
  XCircle,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { UpiQrCard } from '@/components/UpiQrCard';
import { useApp } from '@/context/AppContext';
import { api } from '@/lib/api';
import { formatClock, formatDistance, formatInr, matchStatusLabel } from '@/lib/format';
import type { ChatMessage, EnrichedMatch } from '@/lib/types';

const SwapMap = dynamic(() => import('@/components/SwapMap'), { ssr: false });

const RATING_TAGS = ['Exact cash notes', 'On time', 'Fast UPI', 'Friendly', 'Safe spot'];

export default function MatchRoomPage() {
  const params = useParams<{ id: string }>();
  const matchId = params.id;
  const router = useRouter();
  const { user, socket, location, pushToast, refreshMe } = useApp();

  const [data, setData] = useState<EnrichedMatch | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [utrInput, setUtrInput] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const [stars, setStars] = useState(5);
  const [selectedTags, setSelectedTags] = useState<string[]>(['On time', 'Fast UPI']);
  const [comment, setComment] = useState('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const loadMatch = useCallback(async () => {
    try {
      const res = await api.getMatch(matchId);
      setData(res);
      setMessages(res.messages);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [matchId]);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    void loadMatch();
  }, [user, loadMatch]);

  useEffect(() => {
    if (!socket || !matchId) return;
    socket.emit('match:join', matchId);

    const onUpdated = (payload: { matchId: string; data: EnrichedMatch }) => {
      if (payload.matchId === matchId) {
        setData(payload.data);
        setMessages(payload.data.messages);
      }
    };
    const onMessage = (msg: ChatMessage) => {
      if (msg.matchId === matchId) {
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      }
    };

    socket.on('match:updated', onUpdated);
    socket.on('chat:message', onMessage);
    return () => {
      socket.off('match:updated', onUpdated);
      socket.off('chat:message', onMessage);
    };
  }, [socket, matchId]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const runAction = async (key: string, fn: () => Promise<EnrichedMatch>, successMsg: string) => {
    setError(null);
    setBusyAction(key);
    try {
      const updated = await fn();
      setData(updated);
      setMessages(updated.messages);
      pushToast({ title: successMsg, tone: 'emerald' });
      if (updated.match.status === 'COMPLETED') {
        void refreshMe();
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || !socket) return;
    socket.emit('chat:send', { matchId, body: chatInput.trim() });
    setChatInput('');
  };

  const handleRate = async () => {
    setError(null);
    setBusyAction('rate');
    try {
      const res = await api.rateMatch(matchId, { stars, tags: selectedTags, comment });
      setData(res.match);
      pushToast({ title: 'Reliability rating submitted', tone: 'emerald' });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyAction(null);
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center">
        <h2 className="text-lg font-bold text-slate-900">Sign in to view this handshake room</h2>
        <Link
          href="/auth"
          className="mt-4 inline-flex items-center rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white"
        >
          Verify Phone OTP
        </Link>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
        Loading handshake room…
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-md rounded-3xl border border-rose-200 bg-rose-50 p-6 text-center">
        <p className="text-sm font-bold text-rose-800">{error || 'Match not found.'}</p>
        <Link href="/" className="mt-3 inline-block text-xs font-semibold text-rose-700 underline">
          Return to Live Radar
        </Link>
      </div>
    );
  }

  const { match, myRole, counterparty, payeeUpiId, upiDeepLink } = data;
  const badge = matchStatusLabel(match.status);
  const steps = [
    { label: 'Accepted', done: match.cashHolderAccepted && match.upiHolderAccepted },
    { label: 'PIN Verified', done: ['PIN_VERIFIED', 'UPI_INITIATED', 'COMPLETED'].includes(match.status) },
    { label: 'UPI / UTR', done: ['UPI_INITIATED', 'COMPLETED'].includes(match.status) || Boolean(match.upiUtr) },
    { label: '1:1 Settled', done: match.status === 'COMPLETED' },
  ];

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Live Radar
        </Link>
        <span className={`rounded-full border px-3 py-1 text-xs font-bold ${badge.tone}`}>
          {badge.text}
        </span>
      </div>

      {/* Summary Banner */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wide text-emerald-700">
              {myRole === 'CASH_HOLDER'
                ? 'You give Physical Cash · You receive UPI'
                : 'You send UPI · You receive Physical Cash'}
            </div>
            <h1 className="mt-1 flex flex-wrap items-baseline gap-2.5 text-2xl font-extrabold text-slate-900">
              <span className="font-mono">{formatInr(match.amountInr)}</span>
              <span className="text-sm font-semibold text-slate-500">
                1:1 Swap with {counterparty.displayName}
              </span>
            </h1>
            <p className="mt-1 text-xs text-slate-600">
              {formatDistance(match.distanceM)} apart (~{match.walkingMinutes} min walk) · Safe zone:{' '}
              <strong className="text-slate-900">{match.safeZone.name}</strong> · Commission saved:{' '}
              <strong className="text-emerald-700">{formatInr(match.estimatedSavedInr)}</strong>
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5">
            <ShieldCheck className="h-5 w-5 text-emerald-600" />
            <div>
              <div className="text-[10px] font-bold uppercase text-emerald-700">Peer Trust</div>
              <div className="font-mono text-sm font-bold text-slate-900">
                ★ {counterparty.ratingAvg.toFixed(1)} · {counterparty.completedSwaps} swaps
              </div>
            </div>
          </div>
        </div>

        {/* Stepper */}
        <div className="mt-5 grid grid-cols-4 gap-2">
          {steps.map((s, idx) => (
            <div key={s.label} className="space-y-1">
              <div className={`h-1.5 rounded-full ${s.done ? 'bg-emerald-500' : 'bg-slate-200'}`} />
              <div className={`text-[10px] font-bold ${s.done ? 'text-emerald-700' : 'text-slate-400'}`}>
                {idx + 1}. {s.label}
              </div>
            </div>
          ))}
        </div>
      </section>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
          {error}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        {/* LEFT: Handshake Controls */}
        <section className="space-y-4 lg:col-span-7">
          {/* Accept Step */}
          {match.status === 'PENDING_ACCEPTANCE' && (
            <div className="rounded-3xl border border-amber-200 bg-amber-50/70 p-5">
              <h2 className="text-base font-bold text-slate-900">Confirm Meetup Acceptance</h2>
              <p className="mt-1 text-xs text-slate-700">
                Both peers must accept before the 4-digit session PIN unlocks.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {!data.myAccepted && (
                  <button
                    type="button"
                    disabled={busyAction === 'accept'}
                    onClick={() =>
                      runAction('accept', () => api.acceptMatch(matchId), 'Meetup accepted!')
                    }
                    className="rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    Accept 1:1 Swap
                  </button>
                )}
                {data.myAccepted && (
                  <span className="rounded-xl border border-amber-300 bg-white px-4 py-2 text-xs font-bold text-amber-800">
                    Waiting for {counterparty.displayName} to accept…
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Safety Lock State */}
          {match.status === 'DISPUTED' && (
            <div className="rounded-3xl border border-rose-200 bg-rose-50 p-5">
              <h2 className="text-base font-bold text-rose-900">Safety Lock Triggered</h2>
              <p className="mt-1 text-xs leading-relaxed text-rose-800">
                Too many incorrect 4-digit PIN attempts were entered, so this handshake has been locked to protect both peers. No funds were held by CashSwap — cancel this meetup and start a fresh match if needed.
              </p>
            </div>
          )}

          {/* 4-Digit Session PIN Verification */}
          {!['PENDING_ACCEPTANCE', 'CANCELLED', 'DISPUTED'].includes(match.status) && (
            <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-emerald-600" />
                  <h2 className="text-sm font-bold text-slate-900">4-Digit Session PIN Handshake</h2>
                </div>
                {match.pinVerifiedAt && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Verified in person
                  </span>
                )}
              </div>

              {match.sessionPin && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-900 p-4 text-white">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                      Your Shared Session PIN
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-300">
                      Match this PIN with {counterparty.displayName} face-to-face at {match.safeZone.name}.
                    </p>
                  </div>
                  <div className="font-mono text-3xl font-extrabold tracking-[0.28em] text-white">
                    {match.sessionPin}
                  </div>
                </div>
              )}

              {match.status === 'ACCEPTED' && (
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    maxLength={4}
                    placeholder="Enter 4-digit PIN to verify"
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-sm font-bold tracking-widest outline-none focus:border-emerald-500 focus:bg-white"
                  />
                  <button
                    type="button"
                    disabled={pinInput.length !== 4 || busyAction === 'pin'}
                    onClick={() =>
                      runAction(
                        'pin',
                        () => api.verifyPin(matchId, pinInput),
                        '4-digit PIN verified!'
                      )
                    }
                    className="rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {busyAction === 'pin' ? 'Checking…' : 'Verify PIN'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Simultaneous 1:1 Settlement: UPI Deep Link + UTR */}
          {['PIN_VERIFIED', 'UPI_INITIATED', 'COMPLETED'].includes(match.status) && (
            <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">
                  Simultaneous 1:1 Settlement (₹0 Fee)
                </h2>
                {match.upiUtr && (
                  <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 font-mono text-[11px] font-bold text-indigo-700 border border-indigo-200">
                    UTR: {match.upiUtr}
                  </span>
                )}
              </div>

              {myRole === 'UPI_HOLDER' && upiDeepLink && payeeUpiId && match.status !== 'COMPLETED' && (
                <UpiQrCard
                  upiDeepLink={upiDeepLink}
                  payeeUpiId={payeeUpiId}
                  payeeName={data.cashHolder.displayName}
                  amountInr={match.amountInr}
                />
              )}

              {myRole === 'UPI_HOLDER' && match.status !== 'COMPLETED' && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Log UPI Transaction Reference (12-digit UTR)
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      placeholder="e.g. 436512345678"
                      value={utrInput}
                      onChange={(e) => setUtrInput(e.target.value.toUpperCase())}
                      className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-xs font-semibold outline-none focus:border-blue-500 focus:bg-white"
                    />
                    <button
                      type="button"
                      disabled={utrInput.trim().length < 10 || busyAction === 'utr'}
                      onClick={() =>
                        runAction(
                          'utr',
                          () => api.submitUtr(matchId, utrInput),
                          'UPI UTR logged & shared with peer!'
                        )
                      }
                      className="rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-blue-700 disabled:opacity-50"
                    >
                      {busyAction === 'utr' ? 'Saving…' : 'Submit UTR'}
                    </button>
                  </div>
                </div>
              )}

              {myRole === 'CASH_HOLDER' && match.status !== 'COMPLETED' && (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs leading-relaxed text-emerald-900">
                  Hand over exactly <strong>{formatInr(match.amountInr)}</strong> in physical cash only
                  after verifying your bank SMS/UPI app credit for the full{' '}
                  <strong>{formatInr(match.amountInr)}</strong>.
                  {match.upiUtr && (
                    <div className="mt-1 font-mono font-bold">
                      Peer logged UTR: {match.upiUtr}
                    </div>
                  )}
                </div>
              )}

              {/* Dual Party Confirmation */}
              {match.status !== 'COMPLETED' ? (
                <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center sm:justify-between">
                  <div className="text-[11px] text-slate-500">
                    You: <strong>{data.myConfirmed ? 'Confirmed' : 'Pending'}</strong> ·{' '}
                    {counterparty.displayName}:{' '}
                    <strong>{data.counterpartyConfirmed ? 'Confirmed' : 'Pending'}</strong>
                  </div>
                  <button
                    type="button"
                    disabled={data.myConfirmed || busyAction === 'confirm'}
                    onClick={() =>
                      runAction(
                        'confirm',
                        () => api.confirmReceived(matchId),
                        `Full ${formatInr(match.amountInr)} receipt confirmed!`
                      )
                    }
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {data.myConfirmed
                      ? 'Waiting for peer confirmation…'
                      : `Confirm Full ${formatInr(match.amountInr)} Received`}
                  </button>
                </div>
              ) : (
                <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-center">
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-emerald-600 text-white">
                    <CheckCircle2 className="h-6 w-6" />
                  </div>
                  <h3 className="mt-2 text-base font-extrabold text-emerald-950">
                    1:1 Exchange Complete — 100% Value Retained!
                  </h3>
                  <p className="mt-1 text-xs text-emerald-800">
                    You retained the full <strong>{formatInr(match.amountInr)}</strong> and saved{' '}
                    <strong>{formatInr(match.estimatedSavedInr)}</strong> vs informal 1% shopkeeper cuts.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Post-Swap Rating */}
          {match.status === 'COMPLETED' && !data.hasRated && (
            <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-3">
              <h3 className="text-sm font-bold text-slate-900">
                Rate {counterparty.displayName}
              </h3>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-label={`Rate ${n} star${n > 1 ? 's' : ''}`}
                    onClick={() => setStars(n)}
                    className="p-1 transition hover:scale-110"
                  >
                    <Star
                      className={`h-6 w-6 ${
                        n <= stars ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                      }`}
                    />
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {RATING_TAGS.map((tag) => {
                  const active = selectedTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() =>
                        setSelectedTags((prev) =>
                          active ? prev.filter((t) => t !== tag) : [...prev, tag]
                        )
                      }
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                        active
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
              <input
                type="text"
                placeholder="Optional feedback note…"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-emerald-500 focus:bg-white"
              />
              <button
                type="button"
                disabled={busyAction === 'rate'}
                onClick={handleRate}
                className="rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
              >
                Submit Reliability Rating
              </button>
            </div>
          )}

          {match.status !== 'COMPLETED' && match.status !== 'CANCELLED' && (
            <button
              type="button"
              onClick={async () => {
                await runAction(
                  'cancel',
                  () => api.cancelMatch(matchId, 'User cancelled before settlement'),
                  'Match cancelled cleanly.'
                );
                router.push('/');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 hover:text-rose-700"
            >
              <XCircle className="h-4 w-4" />
              Cancel meetup (no funds held)
            </button>
          )}
        </section>

        {/* RIGHT: Safe-Zone Map + Ephemeral Encrypted Chat */}
        <section className="space-y-4 lg:col-span-5">
          <div className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-xs space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                  Suggested Public Safe Zone
                </div>
                <div className="text-sm font-bold text-slate-900">{match.safeZone.name}</div>
                <div className="text-[11px] text-slate-500">{match.safeZone.safetyTip}</div>
              </div>
              {match.safeZone.is24x7 && (
                <span className="shrink-0 rounded-md bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white">
                  24×7
                </span>
              )}
            </div>
            <SwapMap
              center={{ lat: location.lat, lng: location.lng }}
              highlightedSafeZone={match.safeZone}
              routePoints={[
                [location.lat, location.lng],
                [match.safeZone.latitude, match.safeZone.longitude],
              ]}
              heightClass="h-[220px]"
            />
          </div>

          <div className="flex h-[320px] flex-col rounded-3xl border border-slate-200/80 bg-white shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                <MessageSquare className="h-4 w-4 text-blue-600" />
                Ephemeral Match Chat
              </div>
              <span className="text-[10px] font-medium text-slate-400">Real-time Socket.IO</span>
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
              {messages.map((msg) => {
                if (msg.kind === 'SYSTEM') {
                  return (
                    <div
                      key={msg.id}
                      className="rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-600"
                    >
                      <span className="font-bold text-slate-800">Shield:</span> {msg.body}
                    </div>
                  );
                }
                const mine = msg.senderId === user.id;
                return (
                  <div key={msg.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed ${
                        mine
                          ? 'bg-slate-900 text-white'
                          : 'border border-slate-200 bg-slate-50 text-slate-800'
                      }`}
                    >
                      {!mine && (
                        <div className="mb-0.5 text-[10px] font-bold text-emerald-700">
                          {msg.senderName}
                        </div>
                      )}
                      {msg.body}
                    </div>
                    <span className="mt-0.5 text-[10px] text-slate-400">
                      {formatClock(msg.createdAt)}
                    </span>
                  </div>
                );
              })}
              <div ref={chatEndRef} />
            </div>

            <form
              onSubmit={handleSendChat}
              className="flex items-center gap-2 border-t border-slate-100 p-3"
            >
              <input
                type="text"
                placeholder="Share landmark clue (e.g. wearing blue jacket)…"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-emerald-500 focus:bg-white"
              />
              <button
                type="submit"
                disabled={!chatInput.trim()}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white transition hover:bg-emerald-700 disabled:opacity-40"
                aria-label="Send message"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </section>
      </div>
    </div>
  );
}
