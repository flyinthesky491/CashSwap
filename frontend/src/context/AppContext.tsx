'use client';

import { useRouter } from 'next/navigation';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { api, getStoredToken, setStoredToken, WS_URL } from '@/lib/api';
import { LOCATION_PRESETS, type EnrichedMatch, type SwapRequest, type User } from '@/lib/types';

export interface UserLocation {
  lat: number;
  lng: number;
  label: string;
  source: 'GPS' | 'PRESET';
}

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone: 'emerald' | 'blue' | 'amber' | 'rose';
  actionHref?: string;
  actionLabel?: string;
}

interface AppContextValue {
  user: User | null;
  token: string | null;
  dailyUsedInr: number;
  activeRequest: SwapRequest | null;
  loadingAuth: boolean;
  socket: Socket | null;
  socketConnected: boolean;
  boardTick: number;
  location: UserLocation;
  setLocationPreset: (presetId: string) => void;
  useLiveGps: () => Promise<boolean>;
  setSession: (token: string, user: User, dailyUsedInr?: number) => void;
  refreshMe: () => Promise<void>;
  setActiveRequest: (req: SwapRequest | null) => void;
  setDailyUsedInr: (amount: number) => void;
  logout: () => void;
  toasts: ToastItem[];
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

const DEFAULT_LOC: UserLocation = {
  lat: LOCATION_PRESETS[0].lat,
  lng: LOCATION_PRESETS[0].lng,
  label: `${LOCATION_PRESETS[0].label}, ${LOCATION_PRESETS[0].city}`,
  source: 'PRESET',
};

export function AppProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [dailyUsedInr, setDailyUsedInr] = useState(0);
  const [activeRequest, setActiveRequest] = useState<SwapRequest | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [socketConnected, setSocketConnected] = useState(false);
  const [boardTick, setBoardTick] = useState(0);
  const [location, setLocation] = useState<UserLocation>(DEFAULT_LOC);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const socketRef = useRef<Socket | null>(null);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastItem, 'id'>) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-1), { ...toast, id }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const refreshMe = useCallback(async () => {
    const stored = getStoredToken();
    if (!stored) {
      setUser(null);
      setToken(null);
      setActiveRequest(null);
      setLoadingAuth(false);
      return;
    }
    try {
      const res = await api.getMe();
      setToken(stored);
      setUser(res.user);
      setDailyUsedInr(res.dailyUsedInr);
      setActiveRequest(res.activeRequest);
    } catch {
      setStoredToken(null);
      setToken(null);
      setUser(null);
      setActiveRequest(null);
    } finally {
      setLoadingAuth(false);
    }
  }, []);

  useEffect(() => {
    void refreshMe();
    // Register PWA service worker silently
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, [refreshMe]);

  // Connect Socket.IO whenever token changes
  useEffect(() => {
    const s = io(WS_URL, {
      auth: token ? { token } : undefined,
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 8,
    });
    socketRef.current = s;

    s.on('connect', () => setSocketConnected(true));
    s.on('disconnect', () => setSocketConnected(false));
    s.on('board:refresh', () => setBoardTick((n) => n + 1));

    s.on('match:created', (payload: { matchId: string; data: EnrichedMatch }) => {
      setBoardTick((n) => n + 1);
      void refreshMe();
      if (
        typeof window !== 'undefined' &&
        window.location.pathname === `/match/${payload.matchId}`
      ) {
        return;
      }
      pushToast({
        title: `Matched! ₹${payload.data.match.amountInr.toLocaleString('en-IN')} 1:1 Swap`,
        description: `${payload.data.counterparty.displayName} is ${payload.data.match.distanceM}m away at ${payload.data.match.safeZone.name}.`,
        tone: 'emerald',
        actionHref: `/match/${payload.matchId}`,
        actionLabel: 'Open Handshake',
      });
    });

    s.on('match:updated', (payload: { matchId: string; data: EnrichedMatch }) => {
      setBoardTick((n) => n + 1);
      if (['COMPLETED', 'CANCELLED', 'DISPUTED'].includes(payload.data.match.status)) {
        void refreshMe();
      }
    });

    return () => {
      s.disconnect();
      socketRef.current = null;
    };
  }, [token, pushToast, refreshMe]);

  const setSession = useCallback((newToken: string, newUser: User, used?: number) => {
    setStoredToken(newToken);
    setToken(newToken);
    setUser(newUser);
    if (used !== undefined) setDailyUsedInr(used);
  }, []);

  const logout = useCallback(() => {
    setStoredToken(null);
    setToken(null);
    setUser(null);
    setActiveRequest(null);
    setDailyUsedInr(0);
    pushToast({ title: 'Signed out cleanly', tone: 'blue' });
    router.push('/');
  }, [pushToast, router]);

  const setLocationPreset = useCallback(
    (presetId: string) => {
      const p = LOCATION_PRESETS.find((x) => x.id === presetId);
      if (!p) return;
      setLocation({
        lat: p.lat,
        lng: p.lng,
        label: `${p.label}, ${p.city}`,
        source: 'PRESET',
      });
      void api.seedArea(p.lat, p.lng).catch(() => {});
      pushToast({
        title: `Location set to ${p.label}`,
        description: 'Nearby peer radar refreshed.',
        tone: 'blue',
      });
    },
    [pushToast]
  );

  const useLiveGps = useCallback(async (): Promise<boolean> => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      pushToast({
        title: 'Geolocation not supported',
        description: 'Pick a preset market or campus location instead.',
        tone: 'amber',
      });
      return false;
    }
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = Number(pos.coords.latitude.toFixed(6));
          const lng = Number(pos.coords.longitude.toFixed(6));
          setLocation({
            lat,
            lng,
            label: `Live GPS (${lat.toFixed(3)}, ${lng.toFixed(3)})`,
            source: 'GPS',
          });
          void api.seedArea(lat, lng).catch(() => {});
          pushToast({
            title: 'Live GPS locked',
            description: 'Showing peers & safe zones near your exact coordinates.',
            tone: 'emerald',
          });
          resolve(true);
        },
        () => {
          pushToast({
            title: 'GPS permission unavailable',
            description: 'Using preset location — you can also simulate GPS in Chrome DevTools.',
            tone: 'amber',
          });
          resolve(false);
        },
        { enableHighAccuracy: true, timeout: 7000 }
      );
    });
  }, [pushToast]);

  return (
    <AppContext.Provider
      value={{
        user,
        token,
        dailyUsedInr,
        activeRequest,
        loadingAuth,
        socket: socketRef.current,
        socketConnected,
        boardTick,
        location,
        setLocationPreset,
        useLiveGps,
        setSession,
        refreshMe,
        setActiveRequest,
        setDailyUsedInr,
        logout,
        toasts,
        pushToast,
        dismissToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
