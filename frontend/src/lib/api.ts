import type {
  EnrichedMatch,
  NearbyBoardItem,
  NearbySwapCandidate,
  PlatformStats,
  SafeZone,
  SwapMode,
  SwapRequest,
  User,
} from './types';

export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
export const WS_URL = process.env.NEXT_PUBLIC_WS_URL || API_URL;

const TOKEN_KEY = 'cashswap_token';

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  if (token) window.localStorage.setItem(TOKEN_KEY, token);
  else window.localStorage.removeItem(TOKEN_KEY);
}

async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
    cache: 'no-store',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  // Meta
  getStats: () => apiFetch<PlatformStats>('/api/meta/stats'),
  getSafeZones: (lat: number, lng: number) =>
    apiFetch<{ safeZones: SafeZone[] }>(`/api/meta/safe-zones?lat=${lat}&lng=${lng}`),

  // Auth
  sendOtp: (phone: string) =>
    apiFetch<{ ok: boolean; phone: string; message: string; devOtp?: string }>('/api/auth/otp/send', {
      method: 'POST',
      body: JSON.stringify({ phone }),
    }),
  verifyOtp: (payload: { phone: string; code: string; displayName?: string; upiId?: string | null }) =>
    apiFetch<{ token: string; user: User; dailyUsedInr: number }>('/api/auth/otp/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getMe: () =>
    apiFetch<{ user: User; dailyUsedInr: number; activeRequest: SwapRequest | null }>('/api/auth/me'),
  updateMe: (patch: { displayName?: string; upiId?: string | null }) =>
    apiFetch<{ user: User }>('/api/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  // Swaps
  getNearby: (params: {
    lat: number;
    lng: number;
    radiusM?: number;
    mode?: SwapMode;
    amountInr?: number;
  }) => {
    const qs = new URLSearchParams({
      lat: String(params.lat),
      lng: String(params.lng),
      radiusM: String(params.radiusM ?? 1500),
    });
    if (params.mode) qs.set('mode', params.mode);
    if (params.amountInr) qs.set('amountInr', String(params.amountInr));
    return apiFetch<{
      board: NearbyBoardItem[];
      candidates?: NearbySwapCandidate[];
      commissionSavedInr?: number;
    }>(`/api/swaps/nearby?${qs.toString()}`);
  },
  seedArea: (latitude: number, longitude: number) =>
    apiFetch<{ ok: boolean; board: NearbyBoardItem[] }>('/api/swaps/seed-area', {
      method: 'POST',
      body: JSON.stringify({ latitude, longitude }),
    }),
  broadcastSwap: (payload: {
    mode: SwapMode;
    amountInr: number;
    latitude: number;
    longitude: number;
    radiusM?: number;
    upiId?: string | null;
    note?: string | null;
    landmarkLabel?: string | null;
    exactAmountOnly?: boolean;
    autoMatchNearest?: boolean;
  }) =>
    apiFetch<{
      request: SwapRequest;
      candidates: NearbySwapCandidate[];
      autoMatch: EnrichedMatch | null;
      dailyUsedInr: number;
    }>('/api/swaps/broadcast', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  cancelSwap: (requestId: string) =>
    apiFetch<{ request: SwapRequest }>(`/api/swaps/${requestId}`, { method: 'DELETE' }),

  // Matches
  listMatches: () => apiFetch<{ matches: EnrichedMatch[] }>('/api/matches'),
  createMatch: (myRequestId: string, targetRequestId: string) =>
    apiFetch<EnrichedMatch>('/api/matches', {
      method: 'POST',
      body: JSON.stringify({ myRequestId, targetRequestId }),
    }),
  getMatch: (matchId: string) => apiFetch<EnrichedMatch>(`/api/matches/${matchId}`),
  acceptMatch: (matchId: string) =>
    apiFetch<EnrichedMatch>(`/api/matches/${matchId}/accept`, { method: 'POST' }),
  verifyPin: (matchId: string, pin: string) =>
    apiFetch<EnrichedMatch>(`/api/matches/${matchId}/verify-pin`, {
      method: 'POST',
      body: JSON.stringify({ pin }),
    }),
  submitUtr: (matchId: string, utr: string) =>
    apiFetch<EnrichedMatch>(`/api/matches/${matchId}/upi-utr`, {
      method: 'POST',
      body: JSON.stringify({ utr }),
    }),
  confirmReceived: (matchId: string) =>
    apiFetch<EnrichedMatch>(`/api/matches/${matchId}/confirm`, { method: 'POST' }),
  cancelMatch: (matchId: string, reason?: string) =>
    apiFetch<EnrichedMatch>(`/api/matches/${matchId}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  rateMatch: (matchId: string, payload: { stars: number; tags: string[]; comment?: string }) =>
    apiFetch<{ rating: unknown; match: EnrichedMatch }>(`/api/matches/${matchId}/rate`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
