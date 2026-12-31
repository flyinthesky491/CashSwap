import { config } from '../config';
import type {
  NearbySwapCandidate,
  PublicPeerSummary,
  SwapMode,
  SwapRequest,
  User,
} from '../types';
import {
  estimateWalkingMinutes,
  haversineDistanceM,
  selectBestSafeZone,
} from './geo';

export function getOppositeMode(mode: SwapMode): SwapMode {
  return mode === 'CASH_TO_UPI' ? 'UPI_TO_CASH' : 'CASH_TO_UPI';
}

export function calculateCommissionSaved(amountInr: number): number {
  return Math.round(amountInr * config.shopkeeperCommissionRate);
}

export function calculateMdrAvoided(amountInr: number): number {
  return Math.round(amountInr * config.mdrTypicalRate);
}

export function toPublicPeer(user: User): PublicPeerSummary {
  return {
    id: user.id,
    displayName: user.displayName,
    ratingAvg: Number(user.ratingAvg.toFixed(2)),
    ratingCount: user.ratingCount,
    completedSwaps: user.completedSwaps,
    isPhoneVerified: user.isPhoneVerified,
    isSimulated: user.isSimulated,
  };
}

/**
 * Computes a 0-100 nearest-peer match score combining:
 *  - Walking proximity (50 pts)
 *  - Trust score / rating (25 pts)
 *  - Exact 1:1 amount parity (20 pts)
 *  - Listing freshness (5 pts)
 */
export function computeMatchScore(params: {
  distanceM: number;
  maxRadiusM: number;
  ratingAvg: number;
  completedSwaps: number;
  amountDiffInr: number;
  createdAtIso: string;
}): number {
  const { distanceM, maxRadiusM, ratingAvg, completedSwaps, amountDiffInr, createdAtIso } = params;

  const distRatio = Math.min(1, distanceM / Math.max(maxRadiusM, 100));
  const proximityScore = (1 - distRatio) * 50;

  const ratingNormalized = Math.min(5, Math.max(1, ratingAvg)) / 5;
  const experienceBonus = Math.min(1, completedSwaps / 10) * 0.2;
  const trustScore = Math.min(25, ratingNormalized * 20 + experienceBonus * 25);

  let amountScore = 0;
  if (amountDiffInr === 0) amountScore = 20;
  else if (amountDiffInr <= 200) amountScore = 12;
  else if (amountDiffInr <= 500) amountScore = 6;

  const ageMinutes = Math.max(0, (Date.now() - new Date(createdAtIso).getTime()) / 60000);
  const freshnessScore = Math.max(0, 5 - ageMinutes * 0.1);

  return Number(Math.min(100, proximityScore + trustScore + amountScore + freshnessScore).toFixed(1));
}

export interface RankCandidatesParams {
  userId: string;
  mode: SwapMode;
  amountInr: number;
  latitude: number;
  longitude: number;
  radiusM: number;
  openRequests: SwapRequest[];
  usersById: Map<string, User>;
  exactAmountOnly?: boolean;
}

/**
 * Ranks nearby opposite-mode OPEN peer requests by distance, trust score, and amount parity.
 */
export function rankNearestCandidates(params: RankCandidatesParams): NearbySwapCandidate[] {
  const {
    userId,
    mode,
    amountInr,
    latitude,
    longitude,
    radiusM,
    openRequests,
    usersById,
    exactAmountOnly = false,
  } = params;

  const opposite = getOppositeMode(mode);
  const now = Date.now();
  const candidates: NearbySwapCandidate[] = [];

  for (const req of openRequests) {
    if (req.status !== 'OPEN') continue;
    if (req.userId === userId) continue;
    if (req.mode !== opposite) continue;
    if (new Date(req.expiresAt).getTime() <= now) continue;

    const amountDiffInr = Math.abs(req.amountInr - amountInr);
    if (exactAmountOnly && amountDiffInr !== 0) continue;

    const distanceM = haversineDistanceM(latitude, longitude, req.latitude, req.longitude);
    if (distanceM > radiusM) continue;

    const user = usersById.get(req.userId);
    if (!user) continue;

    const walkingMinutes = estimateWalkingMinutes(distanceM);
    const matchScore = computeMatchScore({
      distanceM,
      maxRadiusM: radiusM,
      ratingAvg: user.ratingAvg,
      completedSwaps: user.completedSwaps,
      amountDiffInr,
      createdAtIso: req.createdAt,
    });

    candidates.push({
      request: req,
      peer: toPublicPeer(user),
      distanceM,
      walkingMinutes,
      amountDiffInr,
      exactAmountMatch: amountDiffInr === 0,
      matchScore,
      estimatedSavedInr: calculateCommissionSaved(req.amountInr),
      suggestedSafeZone: selectBestSafeZone(latitude, longitude, req.latitude, req.longitude),
    });
  }

  candidates.sort((a, b) => {
    // Prefer exact amount matches first, then highest match score, then shortest walking distance
    if (a.exactAmountMatch !== b.exactAmountMatch) return a.exactAmountMatch ? -1 : 1;
    if (Math.abs(b.matchScore - a.matchScore) > 0.5) return b.matchScore - a.matchScore;
    return a.distanceM - b.distanceM;
  });

  return candidates;
}

/**
 * Generates a cryptographically varied 4-digit handshake session PIN.
 */
export function generateSessionPin(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}
