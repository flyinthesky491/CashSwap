'use client';

import { ArrowRight, X } from 'lucide-react';
import Link from 'next/link';
import { useApp } from '@/context/AppContext';

export function ToastProvider() {
  const { toasts, dismissToast } = useApp();
  if (toasts.length === 0) return null;

  const toneClasses = {
    emerald: 'border-emerald-200 bg-white text-slate-900 shadow-emerald-900/10',
    blue: 'border-blue-200 bg-white text-slate-900 shadow-blue-900/10',
    amber: 'border-amber-200 bg-white text-slate-900 shadow-amber-900/10',
    rose: 'border-rose-200 bg-white text-slate-900 shadow-rose-900/10',
  };

  const dotClasses = {
    emerald: 'bg-emerald-500',
    blue: 'bg-blue-500',
    amber: 'bg-amber-500',
    rose: 'bg-rose-500',
  };

  return (
    <div className="pointer-events-none fixed right-4 top-20 z-50 flex w-[calc(100vw-2rem)] max-w-xs flex-col gap-2">
      {toasts.slice(-2).map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto flex items-start gap-2.5 rounded-2xl border p-3 shadow-lg transition-all ${toneClasses[toast.tone]}`}
        >
          <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${dotClasses[toast.tone]}`} />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-slate-900">{toast.title}</p>
            {toast.description && (
              <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{toast.description}</p>
            )}
            {toast.actionHref && (
              <Link
                href={toast.actionHref}
                onClick={() => dismissToast(toast.id)}
                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
              >
                {toast.actionLabel || 'Open'}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
          <button
            onClick={() => dismissToast(toast.id)}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Dismiss notification"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
