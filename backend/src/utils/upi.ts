/**
 * Builds an NPCI-compliant UPI deep link (`upi://pay`) for direct peer-to-peer
 * 1:1 bank transfer with zero CashSwap commission.
 */
export function buildUpiDeepLink(params: {
  payeeVpa: string;
  payeeName: string;
  amountInr: number;
  transactionNote: string;
  transactionRef: string;
}): string {
  const qs = new URLSearchParams({
    pa: params.payeeVpa.trim(),
    pn: params.payeeName.trim().slice(0, 40),
    am: params.amountInr.toFixed(2),
    cu: 'INR',
    tn: params.transactionNote.trim().slice(0, 60),
    tr: params.transactionRef.trim().slice(0, 32),
  });
  return `upi://pay?${qs.toString()}`;
}

/**
 * Validates standard UPI Virtual Payment Address format (e.g. name@okaxis, 9876543210@ybl).
 */
export function isValidUpiId(upiId: string): boolean {
  return /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/.test(upiId.trim());
}

/**
 * Validates 12-digit NPCI UPI Transaction Reference (UTR) or bank reference.
 */
export function isValidUtr(utr: string): boolean {
  return /^[A-Za-z0-9]{10,22}$/.test(utr.trim());
}
