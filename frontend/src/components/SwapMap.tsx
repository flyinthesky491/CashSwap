'use client';

import L from 'leaflet';
import { useEffect, useRef } from 'react';
import { formatDistance, formatInr } from '@/lib/format';
import type { NearbyBoardItem, SafeZone } from '@/lib/types';

interface SwapMapProps {
  center: { lat: number; lng: number };
  radiusM?: number;
  peers?: NearbyBoardItem[];
  safeZones?: SafeZone[];
  highlightedSafeZone?: SafeZone | null;
  routePoints?: Array<[number, number]>;
  heightClass?: string;
  onSelectPeer?: (item: NearbyBoardItem) => void;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export default function SwapMap({
  center,
  radiusM = 1000,
  peers = [],
  safeZones = [],
  highlightedSafeZone = null,
  routePoints,
  heightClass = 'h-[400px] sm:h-[460px]',
  onSelectPeer,
}: SwapMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [center.lat, center.lng],
      zoom: 15,
      zoomControl: true,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    // Walking radar radius
    if (!routePoints) {
      L.circle([center.lat, center.lng], {
        radius: radiusM,
        color: '#059669',
        weight: 1.5,
        dashArray: '6 6',
        fillColor: '#10b981',
        fillOpacity: 0.08,
      }).addTo(group);
    }

    // Current user marker
    const userIcon = L.divIcon({
      className: '',
      html: `<div class="cs-user-pulse"></div>`,
      iconSize: [18, 18],
      iconAnchor: [9, 9],
    });
    L.marker([center.lat, center.lng], { icon: userIcon, zIndexOffset: 500 })
      .bindPopup(`<div style="font-size:12px;"><strong>Your Location</strong><br/>Radar center (${radiusM}m)</div>`)
      .addTo(group);

    // Public safe zones
    const zonesToDraw = highlightedSafeZone ? [highlightedSafeZone] : safeZones;
    zonesToDraw.forEach((zone) => {
      const szIcon = L.divIcon({
        className: '',
        html: `<div style="display:flex;align-items:center;justify-content:center;width:${
          highlightedSafeZone ? 34 : 26
        }px;height:${highlightedSafeZone ? 34 : 26}px;border-radius:10px;background:#0f172a;color:#34d399;border:2px solid #ffffff;box-shadow:0 4px 12px rgba(15,23,42,0.3);font-size:13px;">🛡</div>`,
        iconSize: highlightedSafeZone ? [34, 34] : [26, 26],
        iconAnchor: highlightedSafeZone ? [17, 17] : [13, 13],
      });

      L.marker([zone.latitude, zone.longitude], { icon: szIcon, zIndexOffset: 300 })
        .bindPopup(
          `<div style="min-width:160px;">
            <div style="font-size:10px;font-weight:700;color:#059669;text-transform:uppercase;letter-spacing:0.05em;">Safe-Zone Meetup</div>
            <div style="font-size:13px;font-weight:700;color:#0f172a;margin-top:2px;">${escapeHtml(zone.name)}</div>
            <div style="font-size:11px;color:#475569;margin-top:4px;">${escapeHtml(zone.safetyTip)}</div>
          </div>`
        )
        .addTo(group);
    });

    // Nearby peer markers
    peers.forEach((item) => {
      const isCashHolder = item.request.mode === 'CASH_TO_UPI';
      const bg = isCashHolder ? '#059669' : '#2563eb';
      const label = isCashHolder ? '₹ Cash' : 'UPI';

      const peerIcon = L.divIcon({
        className: '',
        html: `<div style="display:inline-flex;align-items:center;gap:4px;white-space:nowrap;padding:4px 9px;border-radius:9999px;background:${bg};color:#ffffff;font-weight:700;font-size:11px;border:2px solid #ffffff;box-shadow:0 6px 14px rgba(15,23,42,0.22);transform:translate(-50%,-50%);">
          <span>${label}</span>
          <span style="opacity:0.9;">${formatInr(item.request.amountInr)}</span>
        </div>`,
        iconSize: [0, 0],
      });

      const marker = L.marker([item.request.latitude, item.request.longitude], {
        icon: peerIcon,
        zIndexOffset: 200,
      }).bindPopup(
        `<div style="min-width:170px;">
          <div style="font-size:10px;font-weight:700;color:${bg};text-transform:uppercase;">${
            isCashHolder ? 'Has Cash · Needs UPI' : 'Has UPI · Needs Cash'
          }</div>
          <div style="font-size:13px;font-weight:700;color:#0f172a;margin-top:2px;">${escapeHtml(item.peer.displayName)}</div>
          <div style="font-size:12px;font-weight:700;color:#0f172a;margin-top:2px;">${formatInr(
            item.request.amountInr
          )} <span style="font-weight:500;color:#64748b;">· ${formatDistance(item.distanceM)} (~${
          item.walkingMinutes
        }m walk)</span></div>
          <div style="font-size:11px;color:#64748b;margin-top:3px;">★ ${item.peer.ratingAvg.toFixed(
            1
          )} · ${item.peer.completedSwaps} swaps</div>
        </div>`
      );

      if (onSelectPeer) {
        marker.on('click', () => onSelectPeer(item));
      }
      marker.addTo(group);
    });

    // Route polyline for active handshake room
    if (routePoints && routePoints.length >= 2) {
      L.polyline(routePoints, {
        color: '#059669',
        weight: 4,
        dashArray: '8 8',
        opacity: 0.9,
      }).addTo(group);
      const bounds = L.latLngBounds(routePoints);
      map.fitBounds(bounds, { padding: [55, 55], maxZoom: 16 });
    } else {
      map.setView([center.lat, center.lng], radiusM <= 500 ? 16 : radiusM <= 1000 ? 15 : 14);
    }
  }, [center.lat, center.lng, radiusM, peers, safeZones, highlightedSafeZone, routePoints, onSelectPeer]);

  return (
    <div className={`relative w-full overflow-hidden rounded-2xl border border-slate-200 shadow-xs ${heightClass}`}>
      <div ref={containerRef} className="h-full w-full" />
      <div className="pointer-events-none absolute bottom-3 left-3 z-[400] flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/92 px-2.5 py-1.5 text-[10px] font-semibold text-slate-700 shadow-sm backdrop-blur-sm">
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Has Cash
        </span>
        <span className="text-slate-300">·</span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-blue-600" /> Has UPI
        </span>
        <span className="text-slate-300">·</span>
        <span className="inline-flex items-center gap-1">
          <span>🛡</span> Safe Zone
        </span>
      </div>
    </div>
  );
}
