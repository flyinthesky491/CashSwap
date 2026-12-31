'use client';

import { Check, Copy, ExternalLink, Smartphone } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useState } from 'react';
import { formatInr } from '@/lib/format';

interface UpiQrCardProps {
  upiDeepLink: string;
  payeeUpiId: string;
  payeeName: string;
  amountInr: number;
  disabled?: boolean;
}

export function UpiQrCard({ upiDeepLink, payeeUpiId, payeeName, amountInr, disabled }: UpiQrCardProps) {
  const [copied, setCopied] = useState(false);

  const copyVpa = async () => {
    try {
      await navigator.clipboard.writeText(payeeUpiId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div
      className={`rounded-2xl border border-blue-200 bg-gradient-to-b from-blue-50/70 to-white p-4 ${
        disabled ? 'opacity-60 pointer-events-none' : ''
      }`}
    >
      <div className="flex flex-col items-center gap-4 sm:flex-row">
        <div className="rounded-2xl border border-slate-200 bg-white p-2.5 shadow-xs">
          <QRCodeSVG value={upiDeepLink} size={118} level="M" includeMargin={false} />
        </div>
        <div className="min-w-0 flex-1 text-center sm:text-left">
          <div className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-bold text-blue-800">
            <Smartphone className="h-3 w-3" />
            Direct Bank-to-Bank UPI
          </div>
          <h4 className="mt-1.5 text-sm font-bold text-slate-900">
            Pay exactly {formatInr(amountInr)} to {payeeName}
          </h4>
          <div className="mt-1 flex items-center justify-center gap-1.5 sm:justify-start">
            <code className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700">
              {payeeUpiId}
            </code>
            <button
              type="button"
              onClick={copyVpa}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-50"
            >
              {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <a
            href={upiDeepLink}
            className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-blue-700 sm:w-auto"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open UPI App (GPay / PhonePe / Paytm)
          </a>
          <p className="mt-1.5 text-[10px] text-slate-500">
            On desktop, scan the QR with any UPI app. Log the 12-digit UTR below after paying.
          </p>
        </div>
      </div>
    </div>
  );
}
