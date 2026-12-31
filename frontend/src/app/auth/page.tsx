'use client';

import { ArrowRight, KeyRound, Phone, ShieldCheck, Sparkles } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useApp } from '@/context/AppContext';
import { api } from '@/lib/api';

export default function AuthPage() {
  const router = useRouter();
  const { setSession, pushToast } = useApp();

  const [step, setStep] = useState<'PHONE' | 'OTP'>('PHONE');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [upiId, setUpiId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.sendOtp(phone);
      setPhone(res.phone);
      setDevOtp(res.devOtp || null);
      if (res.devOtp) setCode(res.devOtp);
      setStep('OTP');
      pushToast({
        title: 'OTP sent!',
        description: res.devOtp
          ? `Dev preview OTP: ${res.devOtp} (or use 123456)`
          : 'Enter the 6-digit code sent to your mobile.',
        tone: 'blue',
      });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.verifyOtp({
        phone,
        code,
        displayName: displayName.trim() || undefined,
        upiId: upiId.trim() || null,
      });
      setSession(res.token, res.user, res.dailyUsedInr);
      pushToast({
        title: `Welcome, ${res.user.displayName}!`,
        description: 'Phone verified. You can now broadcast and match zero-fee 1:1 swaps.',
        tone: 'emerald',
      });
      router.push('/');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-6 sm:py-10">
      <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-7">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
          <ShieldCheck className="h-6 w-6" />
        </div>

        <h1 className="mt-4 text-xl font-extrabold tracking-tight text-slate-900">
          {step === 'PHONE' ? 'Verify your phone number' : 'Enter 6-digit OTP'}
        </h1>
        <p className="mt-1 text-xs leading-relaxed text-slate-600">
          {step === 'PHONE'
            ? 'Every CashSwap P2P peer is phone-verified to protect in-person cash & UPI handshakes.'
            : `Confirming ${phone}. Add your name and UPI ID so matched peers can pay you at 1:1 parity.`}
        </p>

        {step === 'PHONE' ? (
          <form onSubmit={handleSendOtp} className="mt-5 space-y-4">
            <div>
              <label className="text-xs font-semibold text-slate-700">Mobile Number</label>
              <div className="mt-1.5 flex items-center rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 focus-within:border-emerald-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-emerald-100">
                <Phone className="h-4 w-4 text-slate-400" />
                <input
                  type="tel"
                  required
                  placeholder="+91 98765 43210"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="ml-2.5 w-full bg-transparent font-mono text-sm font-medium text-slate-900 outline-none"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || phone.replace(/\D/g, '').length < 10}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50"
            >
              {loading ? 'Sending OTP…' : 'Send Verification OTP'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerify} className="mt-5 space-y-3.5">
            {devOtp && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                <Sparkles className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  Dev OTP preview: <strong className="font-mono">{devOtp}</strong> (universal test code:{' '}
                  <strong className="font-mono">123456</strong>)
                </span>
              </div>
            )}

            <div>
              <label className="text-xs font-semibold text-slate-700">6-Digit OTP Code</label>
              <div className="mt-1 flex items-center rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 focus-within:border-emerald-500 focus-within:bg-white">
                <KeyRound className="h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  required
                  maxLength={6}
                  pattern="\d{6}"
                  placeholder="123456"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="ml-2.5 w-full bg-transparent font-mono text-base font-bold tracking-[0.25em] text-slate-900 outline-none"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700">Display Name</label>
              <input
                type="text"
                placeholder="e.g. Sagar"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700">
                Default UPI ID <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <input
                type="text"
                placeholder="sagar@okaxis"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
              />
            </div>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || code.length !== 6}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50"
            >
              {loading ? 'Verifying…' : 'Verify & Start Swapping'}
              <ArrowRight className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setStep('PHONE')}
              className="w-full py-1 text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              Change phone number
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
