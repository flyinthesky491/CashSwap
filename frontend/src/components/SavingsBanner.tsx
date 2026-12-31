'use client';

import { ShieldCheck, Sparkles, TrendingDown } from 'lucide-react';
import { formatInr } from '@/lib/format';

export function SavingsBanner({ amountInr }: { amountInr: number }) {
  const shopkeeperFee = Math.round(amountInr * 0.01);
  const shopkeeperGets = amountInr - shopkeeperFee;
  const mdrAvoided = Math.round(amountInr * 0.015);

  return (
    <div className="rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/90 via-white to-blue-50/60 p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800">
          <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
          Exact 1:1 Parity Guarantee
        </div>
        <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 font-mono text-[11px] font-bold text-white">
          ₹0 Fee
        </span>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-emerald-200/70 bg-white/90 p-2.5">
          <div className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
            Via CashSwap P2P
          </div>
          <div className="mt-0.5 font-mono text-lg font-bold text-slate-900">
            {formatInr(amountInr)}
          </div>
          <div className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-emerald-700">
            <ShieldCheck className="h-3 w-3" />
            100% value retained
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-slate-50/90 p-2.5">
          <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            Informal Shopkeeper (1%)
          </div>
          <div className="mt-0.5 font-mono text-lg font-bold text-slate-400 line-through decoration-rose-400/80">
            {formatInr(shopkeeperGets)}
          </div>
          <div className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-rose-600">
            <TrendingDown className="h-3 w-3" />
            Lose {formatInr(shopkeeperFee)} commission
          </div>
        </div>
      </div>

      <p className="mt-2.5 text-[11px] leading-relaxed text-slate-600">
        Direct P2P saves <strong className="font-semibold text-emerald-800">{formatInr(shopkeeperFee)}</strong> in
        cash-exchange cuts & avoids ~<strong className="font-semibold text-slate-800">{formatInr(mdrAvoided)}</strong>{' '}
        in hidden merchant MDR price markups. CashSwap never holds user funds.
      </p>
    </div>
  );
}
