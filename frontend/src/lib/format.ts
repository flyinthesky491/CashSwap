export function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)}m`;
  return `${(meters / 1000).toFixed(1)}km`;
}

export function formatTimeAgo(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function formatClock(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function modeLabel(mode: 'CASH_TO_UPI' | 'UPI_TO_CASH'): string {
  return mode === 'CASH_TO_UPI' ? 'Give Cash → Get UPI' : 'Give UPI → Get Cash';
}

export function matchStatusLabel(status: string): { text: string; tone: string } {
  switch (status) {
    case 'PENDING_ACCEPTANCE':
      return { text: 'Awaiting Accept', tone: 'bg-amber-50 text-amber-700 border-amber-200' };
    case 'ACCEPTED':
      return { text: 'En Route · Verify PIN', tone: 'bg-blue-50 text-blue-700 border-blue-200' };
    case 'PIN_VERIFIED':
      return { text: 'PIN Verified · Pay Now', tone: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    case 'UPI_INITIATED':
      return { text: 'UTR Logged · Confirm', tone: 'bg-indigo-50 text-indigo-700 border-indigo-200' };
    case 'COMPLETED':
      return { text: 'Completed · 1:1 Settled', tone: 'bg-emerald-600 text-white border-emerald-600' };
    case 'CANCELLED':
      return { text: 'Cancelled', tone: 'bg-slate-100 text-slate-600 border-slate-200' };
    case 'DISPUTED':
      return { text: 'Safety Lock', tone: 'bg-rose-50 text-rose-700 border-rose-200' };
    default:
      return { text: status, tone: 'bg-slate-100 text-slate-600 border-slate-200' };
  }
}
