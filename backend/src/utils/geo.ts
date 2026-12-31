import type { SafeZone, SafeZoneCategory } from '../types';

const EARTH_RADIUS_M = 6371000;
const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz';

/**
 * Great-circle Haversine distance in meters between two GPS coordinates.
 */
export function haversineDistanceM(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_M * c);
}

/**
 * Estimates walking time in minutes (~80 m/min urban walking pace).
 */
export function estimateWalkingMinutes(distanceM: number): number {
  return Math.max(1, Math.ceil(distanceM / 80));
}

/**
 * Encodes latitude/longitude into a GeoHash string (precision 7 ≈ 150m × 150m cell).
 */
export function encodeGeoHash(latitude: number, longitude: number, precision = 7): string {
  let minLat = -90;
  let maxLat = 90;
  let minLon = -180;
  let maxLon = 180;
  let isEven = true;
  let bit = 0;
  let ch = 0;
  let hash = '';

  while (hash.length < precision) {
    if (isEven) {
      const mid = (minLon + maxLon) / 2;
      if (longitude >= mid) {
        ch |= 1 << (4 - bit);
        minLon = mid;
      } else {
        maxLon = mid;
      }
    } else {
      const mid = (minLat + maxLat) / 2;
      if (latitude >= mid) {
        ch |= 1 << (4 - bit);
        minLat = mid;
      } else {
        maxLat = mid;
      }
    }
    isEven = !isEven;
    if (bit < 4) {
      bit++;
    } else {
      hash += BASE32[ch];
      bit = 0;
      ch = 0;
    }
  }
  return hash;
}

/**
 * Offsets a GPS coordinate by meters north and east (used for safe zones & campus simulation).
 */
export function offsetCoords(
  lat: number,
  lng: number,
  northMeters: number,
  eastMeters: number
): { latitude: number; longitude: number } {
  const dLat = northMeters / EARTH_RADIUS_M;
  const dLng = eastMeters / (EARTH_RADIUS_M * Math.cos((Math.PI * lat) / 180));
  return {
    latitude: Number((lat + (dLat * 180) / Math.PI).toFixed(6)),
    longitude: Number((lng + (dLng * 180) / Math.PI).toFixed(6)),
  };
}

/**
 * Generates contextual public safe-zone landmarks anchored around a given location
 * so safe-zone meetup prompts work in any neighborhood, campus, or city worldwide.
 */
export function getLocalSafeZones(centerLat: number, centerLng: number): SafeZone[] {
  const templates: Array<{
    suffix: string;
    name: string;
    category: SafeZoneCategory;
    northM: number;
    eastM: number;
    safetyTip: string;
    is24x7: boolean;
  }> = [
    {
      suffix: 'metro',
      name: 'Main Gate / Transit Plaza',
      category: 'METRO',
      northM: 120,
      eastM: 85,
      safetyTip: 'CCTV-monitored entrance with security guard desk.',
      is24x7: false,
    },
    {
      suffix: 'atm',
      name: 'Public ATM Lobby & Kiosk',
      category: 'ATM_LOBBY',
      northM: -90,
      eastM: 110,
      safetyTip: 'Well-lit glass lobby — count cash inside before confirming.',
      is24x7: true,
    },
    {
      suffix: 'market',
      name: 'Central Market Clock Entrance',
      category: 'MARKET_GATE',
      northM: 175,
      eastM: -140,
      safetyTip: 'High footfall open area near main pedestrian walkway.',
      is24x7: false,
    },
    {
      suffix: 'campus',
      name: 'Campus Library Courtyard',
      category: 'CAMPUS',
      northM: -160,
      eastM: -95,
      safetyTip: 'Popular student meetup spot with bright evening lighting.',
      is24x7: false,
    },
    {
      suffix: 'bank',
      name: 'Commercial Bank Branch Steps',
      category: 'BANK_BRANCH',
      northM: 40,
      eastM: -210,
      safetyTip: 'Staffed entrance zone with continuous street visibility.',
      is24x7: true,
    },
  ];

  const zonePrefix = encodeGeoHash(centerLat, centerLng, 5);
  return templates.map((t) => {
    const pos = offsetCoords(centerLat, centerLng, t.northM, t.eastM);
    return {
      id: `sz-${zonePrefix}-${t.suffix}`,
      name: t.name,
      category: t.category,
      latitude: pos.latitude,
      longitude: pos.longitude,
      safetyTip: t.safetyTip,
      is24x7: t.is24x7,
    };
  });
}

/**
 * Selects the nearest safe-zone meetup point relative to the midpoint between two peers.
 */
export function selectBestSafeZone(
  latA: number,
  lngA: number,
  latB: number,
  lngB: number
): SafeZone {
  const midLat = (latA + latB) / 2;
  const midLng = (lngA + lngB) / 2;
  const zones = getLocalSafeZones(midLat, midLng);

  let best = zones[0];
  let bestDist = Infinity;
  for (const zone of zones) {
    const d = haversineDistanceM(midLat, midLng, zone.latitude, zone.longitude);
    if (d < bestDist) {
      bestDist = d;
      best = zone;
    }
  }
  return best;
}
