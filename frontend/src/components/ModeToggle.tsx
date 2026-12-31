'use client';

import { Banknote, Smartphone } from 'lucide-react';
import type { SwapMode } from '@/lib/types';

interface ModeToggleProps {
  value: SwapMode;
  onChange: (mode: SwapMode) => void;
}

export function ModeToggle({ value, onChange }: ModeToggleProps) {
  return (
    <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1.5">
      <button
        type="button"
        onClick={() => onChange('CASH_TO_UPI')}
        className={`flex flex-col items-start rounded-xl px-3.5 py-2.5 text-left transition ${
          value === 'CASH_TO_UPI'
            ? 'bg-white text-slate-900 shadow-sm ring-1 ring-emerald-200'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        <div className="flex items-center gap-1.5">
          <Banknote
            className={`h-4 w-4 ${value === 'CASH_TO_UPI' ? 'text-emerald-600' : 'text-slate-400'}`}
          />
          <span className="text-xs font-bold">Give Cash</span>
        </div>
        <span className="mt-0.5 text-[11px] font-medium text-slate-500">Get full UPI in bank</span>
      </button>

      <button
        type="button"
        onClick={() => onChange('UPI_TO_CASH')}
        className={`flex flex-col items-start rounded-xl px-3.5 py-2.5 text-left transition ${
          value === 'UPI_TO_CASH'
            ? 'bg-white text-slate-900 shadow-sm ring-1 ring-blue-200'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        <div className="flex items-center gap-1.5">
          <Smartphone
            className={`h-4 w-4 ${value === 'UPI_TO_CASH' ? 'text-blue-600' : 'text-slate-400'}`}
          />
          <span className="text-xs font-bold">Give UPI</span>
        </div>
        <span className="mt-0.5 text-[11px] font-medium text-slate-500">Get physical cash</span>
      </button>
    </div>
  );
}
