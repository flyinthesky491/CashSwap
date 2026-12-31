import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { config } from '../config';
import type {
  ChatMessage,
  EnrichedMatch,
  Match,
  NearbySwapCandidate,
  RatingRecord,
  StoreSchema,
  SwapMode,
  SwapRequest,
  User,
} from '../types';
import {
  encodeGeoHash,
  estimateWalkingMinutes,
  haversineDistanceM,
  offsetCoords,
  selectBestSafeZone,
} from '../utils/geo';
import {
  calculateCommissionSaved,
  generateSessionPin,
  rankNearestCandidates,
  toPublicPeer,
} from '../utils/matching';
import { buildUpiDeepLink } from '../utils/upi';
import { spatialInfra } from './postgres';

interface OtpEntry {
  code: string;
  expiresAt: number;
}

const DEFAULT_DEMO_CENTER = { lat: 28.6315, lng: 77.2167 }; // Connaught Place, New Delhi

export class CashSwapStore {
  private data: StoreSchema = {
    users: [],
    swapRequests: [],
    matches: [],
    chatMessages: [],
    ratings: [],
  };
  private otps = new Map<string, OtpEntry>();
  private persistTimer: NodeJS.Timeout | null = null;
  private seededAnchor: { lat: number; lng: number } | null = null;

  constructor(private readonly filePath: string | null = config.dataFilePath) {
    this.load();
    this.ensureSeedPeers(DEFAULT_DEMO_CENTER.lat, DEFAULT_DEMO_CENTER.lng);
  }

  private load(): void {
    if (!this.filePath) return;
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        const parsed = JSON.parse(raw) as StoreSchema;
        this.data = {
          users: parsed.users || [],
          swapRequests: parsed.swapRequests || [],
          matches: parsed.matches || [],
          chatMessages: parsed.chatMessages || [],
          ratings: parsed.ratings || [],
        };
      }
    } catch (err) {
      console.warn('[store] Starting with clean store:', (err as Error).message);
    }
  }

  private save(): void {
    if (!this.filePath) return;
    if (this.persistTimer) clearTimeout(this.persistTimer);
    this.persistTimer = setTimeout(() => {
      try {
        fs.mkdirSync(path.dirname(this.filePath!), { recursive: true });
        fs.writeFileSync(this.filePath!, JSON.stringify(this.data, null, 2), 'utf-8');
      } catch (err) {
        console.warn('[store] Failed to persist JSON store:', (err as Error).message);
      }
    }, 60);
  }

  public flushSync(): void {
    if (!this.filePath) return;
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    fs.writeFileSync(this.filePath, JSON.stringify(this.data, null, 2), 'utf-8');
  }

  /**
   * Seeds realistic simulated hyperlocal peers relative to the user's area so
   * nearest-neighbor matching can always be demonstrated immediately.
   */
  public ensureSeedPeers(centerLat: number, centerLng: number): void {
    const seedKeyChanged =
      !this.seededAnchor ||
      haversineDistanceM(this.seededAnchor.lat, this.seededAnchor.lng, centerLat, centerLng) > 1200;

    const existingOpenSim = this.data.swapRequests.filter(
      (r) => r.status === 'OPEN' && this.getUserById(r.userId)?.isSimulated
    );

    if (!seedKeyChanged && existingOpenSim.length >= 4) return;

    // Remove stale simulated OPEN requests when recentering to a new city
    if (seedKeyChanged) {
      this.data.swapRequests = this.data.swapRequests.filter((r) => {
        const owner = this.getUserById(r.userId);
        return !(r.status === 'OPEN' && owner?.isSimulated);
      });
    }

    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString();

    const personas: Array<{
      phone: string;
      displayName: string;
      upiId: string;
      ratingAvg: number;
      ratingCount: number;
      completedSwaps: number;
      mode: SwapMode;
      amountInr: number;
      northM: number;
      eastM: number;
      landmark: string;
      note: string;
    }> = [
      {
        phone: '+919900001001',
        displayName: 'Aarav Verma',
        upiId: 'aarav.verma@okaxis',
        ratingAvg: 4.9,
        ratingCount: 18,
        completedSwaps: 19,
        mode: 'UPI_TO_CASH',
        amountInr: 2000,
        northM: 140,
        eastM: 95,
        landmark: 'Near Main Gate / Transit Plaza',
        note: 'Need ₹2,000 crisp cash for true-price store payment.',
      },
      {
        phone: '+919900001002',
        displayName: 'Priya Nair',
        upiId: 'priya.nair@ybl',
        ratingAvg: 4.8,
        ratingCount: 24,
        completedSwaps: 27,
        mode: 'CASH_TO_UPI',
        amountInr: 2000,
        northM: -110,
        eastM: 130,
        landmark: 'Outside Public ATM Lobby',
        note: 'Have ₹2,000 in ₹500 notes, want full UPI (no 1% cut).',
      },
      {
        phone: '+919900001003',
        displayName: 'Rohan Kulkarni',
        upiId: 'rohan.k@okicici',
        ratingAvg: 4.7,
        ratingCount: 11,
        completedSwaps: 12,
        mode: 'UPI_TO_CASH',
        amountInr: 1000,
        northM: 280,
        eastM: -180,
        landmark: 'Central Market Clock Entrance',
        note: 'Can send instant GPay/PhonePe ₹1,000 for cash.',
      },
      {
        phone: '+919900001004',
        displayName: 'Meera Joshi',
        upiId: 'meera.joshi@ibl',
        ratingAvg: 5.0,
        ratingCount: 15,
        completedSwaps: 15,
        mode: 'CASH_TO_UPI',
        amountInr: 500,
        northM: -240,
        eastM: -160,
        landmark: 'Campus Library Courtyard',
        note: 'Have ₹500 cash, need exact ₹500 in bank via UPI.',
      },
      {
        phone: '+919900001005',
        displayName: 'Kabir Sharma',
        upiId: 'kabir.s@paytm',
        ratingAvg: 4.6,
        ratingCount: 9,
        completedSwaps: 10,
        mode: 'UPI_TO_CASH',
        amountInr: 2000,
        northM: 420,
        eastM: 260,
        landmark: 'Commercial Bank Branch Steps',
        note: 'Ready to meet within 5 mins for ₹2,000 1:1 exchange.',
      },
      {
        phone: '+919900001006',
        displayName: 'Ananya Rao',
        upiId: 'ananya.rao@okhdfcbank',
        ratingAvg: 4.9,
        ratingCount: 31,
        completedSwaps: 34,
        mode: 'CASH_TO_UPI',
        amountInr: 1000,
        northM: 310,
        eastM: 340,
        landmark: 'Near Transit Plaza West Side',
        note: 'Exact ₹1,000 cash ready (2×₹500 notes).',
      },
    ];

    for (const p of personas) {
      let user = this.data.users.find((u) => u.phone === p.phone);
      if (!user) {
        user = {
          id: crypto.randomUUID(),
          phone: p.phone,
          displayName: p.displayName,
          upiId: p.upiId,
          isPhoneVerified: true,
          ratingAvg: p.ratingAvg,
          ratingCount: p.ratingCount,
          completedSwaps: p.completedSwaps,
          totalVolumeInr: p.completedSwaps * 1500,
          totalSavedInr: Math.round(p.completedSwaps * 1500 * config.shopkeeperCommissionRate),
          dailyLimitInr: config.dailySwapLimitInr,
          isSimulated: true,
          createdAt: now,
          updatedAt: now,
        };
        this.data.users.push(user);
      }

      const coords = offsetCoords(centerLat, centerLng, p.northM, p.eastM);
      const req: SwapRequest = {
        id: crypto.randomUUID(),
        userId: user.id,
        mode: p.mode,
        amountInr: p.amountInr,
        note: p.note,
        upiId: p.upiId,
        latitude: coords.latitude,
        longitude: coords.longitude,
        geohash: encodeGeoHash(coords.latitude, coords.longitude),
        landmarkLabel: p.landmark,
        radiusM: 1500,
        status: 'OPEN',
        expiresAt,
        createdAt: now,
        updatedAt: now,
      };
      this.data.swapRequests.push(req);
      void spatialInfra.indexActiveRequest(req.id, req.mode, req.latitude, req.longitude);
    }

    this.seededAnchor = { lat: centerLat, lng: centerLng };
    this.save();
  }

  // ---------------------------------------------------------------------------
  // OTP & Users
  // ---------------------------------------------------------------------------
  public createOtp(phone: string): string {
    const normalized = this.normalizePhone(phone);
    const code = config.devOtpMode
      ? String(Math.floor(100000 + Math.random() * 900000))
      : String(crypto.randomInt(100000, 999999));
    this.otps.set(normalized, { code, expiresAt: Date.now() + 5 * 60 * 1000 });
    return code;
  }

  public verifyOtp(phone: string, code: string): boolean {
    const normalized = this.normalizePhone(phone);
    const trimmed = code.trim();
    if (config.devOtpMode && trimmed === '123456') return true;
    const entry = this.otps.get(normalized);
    if (!entry) return false;
    if (Date.now() > entry.expiresAt) {
      this.otps.delete(normalized);
      return false;
    }
    if (entry.code !== trimmed) return false;
    this.otps.delete(normalized);
    return true;
  }

  public normalizePhone(phone: string): string {
    const digits = phone.replace(/[^\d+]/g, '');
    if (digits.startsWith('+')) return digits;
    if (digits.length === 10) return `+91${digits}`;
    return `+${digits}`;
  }

  public upsertVerifiedUser(phone: string, displayName?: string, upiId?: string | null): User {
    const normalized = this.normalizePhone(phone);
    const now = new Date().toISOString();
    let user = this.data.users.find((u) => u.phone === normalized);
    if (user) {
      if (displayName?.trim()) user.displayName = displayName.trim();
      if (upiId !== undefined) user.upiId = upiId?.trim() || null;
      user.isPhoneVerified = true;
      user.updatedAt = now;
    } else {
      user = {
        id: crypto.randomUUID(),
        phone: normalized,
        displayName: displayName?.trim() || `Peer ${normalized.slice(-4)}`,
        upiId: upiId?.trim() || null,
        isPhoneVerified: true,
        ratingAvg: 5.0,
        ratingCount: 0,
        completedSwaps: 0,
        totalVolumeInr: 0,
        totalSavedInr: 0,
        dailyLimitInr: config.dailySwapLimitInr,
        isSimulated: false,
        createdAt: now,
        updatedAt: now,
      };
      this.data.users.push(user);
    }
    this.save();
    return user;
  }

  public getUserById(userId: string): User | undefined {
    return this.data.users.find((u) => u.id === userId);
  }

  public updateUserProfile(userId: string, patch: { displayName?: string; upiId?: string | null }): User {
    const user = this.getUserById(userId);
    if (!user) throw new Error('User not found');
    if (patch.displayName?.trim()) user.displayName = patch.displayName.trim();
    if (patch.upiId !== undefined) user.upiId = patch.upiId?.trim() || null;
    user.updatedAt = new Date().toISOString();
    this.save();
    return user;
  }

  public getDailyVolumeInr(userId: string): number {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const cutoff = startOfDay.getTime();
    return this.data.matches
      .filter(
        (m) =>
          (m.cashHolderId === userId || m.upiHolderId === userId) &&
          m.status !== 'CANCELLED' &&
          m.status !== 'DISPUTED' &&
          new Date(m.createdAt).getTime() >= cutoff
      )
      .reduce((sum, m) => sum + m.amountInr, 0);
  }

  // ---------------------------------------------------------------------------
  // Swap Requests & Geospatial Queries
  // ---------------------------------------------------------------------------
  public createSwapRequest(params: {
    userId: string;
    mode: SwapMode;
    amountInr: number;
    latitude: number;
    longitude: number;
    radiusM?: number;
    upiId?: string | null;
    note?: string | null;
    landmarkLabel?: string | null;
  }): SwapRequest {
    const user = this.getUserById(params.userId);
    if (!user) throw new Error('User not found');

    const usedToday = this.getDailyVolumeInr(user.id);
    if (usedToday + params.amountInr > user.dailyLimitInr) {
      const remaining = Math.max(0, user.dailyLimitInr - usedToday);
      throw new Error(
        `Daily exchange limit reached. Remaining today: ₹${remaining.toLocaleString('en-IN')} of ₹${user.dailyLimitInr.toLocaleString('en-IN')}.`
      );
    }

    // Cancel any previous open request from this same user to keep matching crisp
    const now = new Date().toISOString();
    for (const existing of this.data.swapRequests) {
      if (existing.userId === user.id && existing.status === 'OPEN') {
        existing.status = 'CANCELLED';
        existing.updatedAt = now;
        void spatialInfra.removeActiveRequest(existing.id, existing.mode);
      }
    }

    if (params.upiId?.trim() && user.upiId !== params.upiId.trim()) {
      user.upiId = params.upiId.trim();
      user.updatedAt = now;
    }

    const req: SwapRequest = {
      id: crypto.randomUUID(),
      userId: user.id,
      mode: params.mode,
      amountInr: Math.round(params.amountInr),
      note: params.note?.trim() || null,
      upiId: params.upiId?.trim() || user.upiId,
      latitude: params.latitude,
      longitude: params.longitude,
      geohash: encodeGeoHash(params.latitude, params.longitude),
      landmarkLabel: params.landmarkLabel?.trim() || null,
      radiusM: Math.min(5000, Math.max(100, params.radiusM || config.defaultSearchRadiusM)),
      status: 'OPEN',
      expiresAt: new Date(Date.now() + config.requestTtlMinutes * 60 * 1000).toISOString(),
      createdAt: now,
      updatedAt: now,
    };

    this.data.swapRequests.push(req);
    void spatialInfra.indexActiveRequest(req.id, req.mode, req.latitude, req.longitude);
    this.save();
    return req;
  }

  public getSwapRequestById(id: string): SwapRequest | undefined {
    return this.data.swapRequests.find((r) => r.id === id);
  }

  public getUserOpenRequest(userId: string): SwapRequest | undefined {
    const now = Date.now();
    return this.data.swapRequests.find(
      (r) =>
        r.userId === userId &&
        r.status === 'OPEN' &&
        new Date(r.expiresAt).getTime() > now
    );
  }

  public cancelSwapRequest(requestId: string, userId: string): SwapRequest {
    const req = this.getSwapRequestById(requestId);
    if (!req) throw new Error('Swap request not found');
    if (req.userId !== userId) throw new Error('Not authorized to cancel this request');
    if (req.status !== 'OPEN') throw new Error('Only OPEN requests can be cancelled');
    req.status = 'CANCELLED';
    req.updatedAt = new Date().toISOString();
    void spatialInfra.removeActiveRequest(req.id, req.mode);
    this.save();
    return req;
  }

  public findNearbyCandidates(params: {
    userId: string;
    mode: SwapMode;
    amountInr: number;
    latitude: number;
    longitude: number;
    radiusM: number;
    exactAmountOnly?: boolean;
  }): NearbySwapCandidate[] {
    const usersById = new Map(this.data.users.map((u) => [u.id, u]));
    return rankNearestCandidates({
      ...params,
      openRequests: this.data.swapRequests,
      usersById,
    });
  }

  /**
   * Lists all OPEN requests near coordinates (for live radar visualization on the map).
   */
  public getNearbyOpenBoard(latitude: number, longitude: number, radiusM = 2000) {
    const now = Date.now();
    return this.data.swapRequests
      .filter((r) => r.status === 'OPEN' && new Date(r.expiresAt).getTime() > now)
      .map((r) => {
        const user = this.getUserById(r.userId);
        if (!user) return null;
        const distanceM = haversineDistanceM(latitude, longitude, r.latitude, r.longitude);
        if (distanceM > radiusM) return null;
        return {
          request: r,
          peer: toPublicPeer(user),
          distanceM,
          walkingMinutes: estimateWalkingMinutes(distanceM),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => a.distanceM - b.distanceM);
  }

  // ---------------------------------------------------------------------------
  // Match Creation & Handshake State Machine
  // ---------------------------------------------------------------------------
  public createMatchFromRequests(reqAId: string, reqBId: string, initiatorUserId: string): Match {
    const reqA = this.getSwapRequestById(reqAId);
    const reqB = this.getSwapRequestById(reqBId);
    if (!reqA || !reqB) throw new Error('One or both swap requests not found');
    if (reqA.status !== 'OPEN' || reqB.status !== 'OPEN') {
      throw new Error('Both swap requests must be OPEN to create a match');
    }
    if (reqA.userId === reqB.userId) throw new Error('Cannot match a user with themselves');
    if (reqA.mode === reqB.mode) throw new Error('Peers must have opposite liquidity modes');

    const cashReq = reqA.mode === 'CASH_TO_UPI' ? reqA : reqB;
    const upiReq = reqA.mode === 'UPI_TO_CASH' ? reqA : reqB;
    const cashUser = this.getUserById(cashReq.userId);
    const upiUser = this.getUserById(upiReq.userId);
    if (!cashUser || !upiUser) throw new Error('Peer user record missing');

    // Enforce exact 1:1 exchange amount parity based on initiator's selected request
    const initiatorReq = initiatorUserId === reqA.userId ? reqA : reqB;
    const amountInr = Math.min(cashReq.amountInr, upiReq.amountInr, initiatorReq.amountInr);
    const distanceM = haversineDistanceM(
      cashReq.latitude,
      cashReq.longitude,
      upiReq.latitude,
      upiReq.longitude
    );
    const walkingMinutes = estimateWalkingMinutes(distanceM);
    const safeZone = selectBestSafeZone(
      cashReq.latitude,
      cashReq.longitude,
      upiReq.latitude,
      upiReq.longitude
    );
    const now = new Date().toISOString();

    const initiatorIsCash = initiatorUserId === cashReq.userId;
    const cashAutoAccept = initiatorIsCash || cashUser.isSimulated;
    const upiAutoAccept = !initiatorIsCash || upiUser.isSimulated;
    const bothAccepted = cashAutoAccept && upiAutoAccept;

    const match: Match = {
      id: crypto.randomUUID(),
      cashHolderId: cashReq.userId,
      upiHolderId: upiReq.userId,
      cashRequestId: cashReq.id,
      upiRequestId: upiReq.id,
      amountInr,
      feeInr: 0,
      estimatedSavedInr: calculateCommissionSaved(amountInr),
      distanceM,
      walkingMinutes,
      matchScore: Number(Math.max(55, 100 - distanceM / 35).toFixed(1)),
      status: bothAccepted ? 'ACCEPTED' : 'PENDING_ACCEPTANCE',
      safeZone,
      sessionPin: generateSessionPin(),
      pinAttempts: 0,
      cashHolderAccepted: cashAutoAccept,
      upiHolderAccepted: upiAutoAccept,
      pinVerifiedAt: null,
      upiUtr: null,
      upiSubmittedAt: null,
      cashHolderConfirmed: false,
      upiHolderConfirmed: false,
      completedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    cashReq.status = 'MATCHED';
    cashReq.updatedAt = now;
    upiReq.status = 'MATCHED';
    upiReq.updatedAt = now;
    void spatialInfra.removeActiveRequest(cashReq.id, cashReq.mode);
    void spatialInfra.removeActiveRequest(upiReq.id, upiReq.mode);

    this.data.matches.push(match);
    this.addSystemMessage(
      match.id,
      `1:1 zero-fee match created for ₹${amountInr.toLocaleString('en-IN')} (${distanceM}m apart, ~${walkingMinutes} min walk). Meet at ${safeZone.name}.`
    );

    if (bothAccepted) {
      this.addSystemMessage(
        match.id,
        `Both peers confirmed meetup! Verify the 4-digit session PIN in person before handing over cash or sending UPI.`
      );
      if (cashUser.isSimulated || upiUser.isSimulated) {
        const simName = cashUser.isSimulated ? cashUser.displayName : upiUser.displayName;
        this.addChatMessage(
          match.id,
          cashUser.isSimulated ? cashUser.id : upiUser.id,
          simName,
          `Hi! I'm heading to ${safeZone.name} right now (~${walkingMinutes} min). Ready for the ₹${amountInr.toLocaleString('en-IN')} 1:1 swap!`,
          'USER'
        );
      }
    }

    this.save();
    return match;
  }

  public getMatchById(matchId: string): Match | undefined {
    return this.data.matches.find((m) => m.id === matchId);
  }

  public listMatchesForUser(userId: string): Match[] {
    return this.data.matches
      .filter((m) => m.cashHolderId === userId || m.upiHolderId === userId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  public acceptMatch(matchId: string, userId: string): Match {
    const match = this.requireParticipantMatch(matchId, userId);
    if (match.status === 'CANCELLED' || match.status === 'COMPLETED') {
      throw new Error(`Cannot accept a ${match.status} match`);
    }

    if (userId === match.cashHolderId) match.cashHolderAccepted = true;
    if (userId === match.upiHolderId) match.upiHolderAccepted = true;

    const cashUser = this.getUserById(match.cashHolderId);
    const upiUser = this.getUserById(match.upiHolderId);
    if (cashUser?.isSimulated) match.cashHolderAccepted = true;
    if (upiUser?.isSimulated) match.upiHolderAccepted = true;

    if (match.cashHolderAccepted && match.upiHolderAccepted && match.status === 'PENDING_ACCEPTANCE') {
      match.status = 'ACCEPTED';
      this.addSystemMessage(
        match.id,
        `Both peers accepted! Ephemeral chat is live. Head to ${match.safeZone.name} and verify the 4-digit PIN.`
      );
    }

    match.updatedAt = new Date().toISOString();
    this.save();
    return match;
  }

  public verifyMatchPin(matchId: string, userId: string, pin: string): Match {
    const match = this.requireParticipantMatch(matchId, userId);
    if (match.status === 'PENDING_ACCEPTANCE') {
      throw new Error('Both peers must accept the match before verifying the PIN');
    }
    if (match.status === 'CANCELLED' || match.status === 'DISPUTED') {
      throw new Error(`Match is ${match.status}`);
    }
    if (match.pinAttempts >= config.maxPinAttempts) {
      match.status = 'DISPUTED';
      match.updatedAt = new Date().toISOString();
      this.addSystemMessage(match.id, 'Too many failed PIN attempts. Handshake locked for safety.');
      this.save();
      throw new Error('Maximum PIN attempts exceeded. Match flagged for safety.');
    }

    if (pin.trim() !== match.sessionPin) {
      match.pinAttempts += 1;
      const now = new Date().toISOString();
      if (match.pinAttempts >= config.maxPinAttempts) {
        match.status = 'DISPUTED';
        match.updatedAt = now;
        this.addSystemMessage(match.id, 'Too many failed PIN attempts. Handshake locked for safety.');
        this.save();
        throw new Error('Maximum PIN attempts exceeded. Match locked for safety.');
      }
      match.updatedAt = now;
      this.save();
      const left = Math.max(0, config.maxPinAttempts - match.pinAttempts);
      throw new Error(`Incorrect 4-digit PIN. ${left} attempt(s) remaining.`);
    }

    if (match.status === 'ACCEPTED') {
      match.status = 'PIN_VERIFIED';
      match.pinVerifiedAt = new Date().toISOString();
      this.addSystemMessage(
        match.id,
        `4-digit PIN verified! Proceed with simultaneous 1:1 exchange: ₹${match.amountInr.toLocaleString('en-IN')} cash ↔ ₹${match.amountInr.toLocaleString('en-IN')} UPI.`
      );
    }
    match.updatedAt = new Date().toISOString();
    this.save();
    return match;
  }

  public submitUpiUtr(matchId: string, userId: string, utr: string): Match {
    const match = this.requireParticipantMatch(matchId, userId);
    if (match.upiHolderId !== userId) {
      throw new Error('Only the UPI Holder submits the UPI transaction reference (UTR)');
    }
    if (match.status !== 'PIN_VERIFIED' && match.status !== 'UPI_INITIATED') {
      throw new Error('Verify the 4-digit session PIN in person before logging the UPI UTR');
    }
    match.upiUtr = utr.trim().toUpperCase();
    match.upiSubmittedAt = new Date().toISOString();
    match.status = 'UPI_INITIATED';
    match.updatedAt = new Date().toISOString();
    this.addSystemMessage(
      match.id,
      `UPI transfer logged with UTR ${match.upiUtr}. Both peers should now verify funds and tap Confirm Full ₹${match.amountInr.toLocaleString('en-IN')} Received.`
    );
    this.save();
    return match;
  }

  public confirmReceived(matchId: string, userId: string): Match {
    const match = this.requireParticipantMatch(matchId, userId);
    if (match.status === 'PENDING_ACCEPTANCE' || match.status === 'ACCEPTED') {
      throw new Error('Verify the 4-digit PIN first before confirming receipt');
    }
    if (match.status === 'CANCELLED' || match.status === 'DISPUTED') {
      throw new Error(`Match is ${match.status}`);
    }

    if (userId === match.cashHolderId) match.cashHolderConfirmed = true;
    if (userId === match.upiHolderId) match.upiHolderConfirmed = true;

    const cashUser = this.getUserById(match.cashHolderId);
    const upiUser = this.getUserById(match.upiHolderId);

    // For simulated demo counterparties, auto-confirm once the real peer confirms receipt
    if (cashUser?.isSimulated) match.cashHolderConfirmed = true;
    if (upiUser?.isSimulated) match.upiHolderConfirmed = true;

    const now = new Date().toISOString();
    if (match.cashHolderConfirmed && match.upiHolderConfirmed && match.status !== 'COMPLETED') {
      match.status = 'COMPLETED';
      match.completedAt = now;

      const cashReq = this.getSwapRequestById(match.cashRequestId);
      const upiReq = this.getSwapRequestById(match.upiRequestId);
      if (cashReq) {
        cashReq.status = 'COMPLETED';
        cashReq.updatedAt = now;
      }
      if (upiReq) {
        upiReq.status = 'COMPLETED';
        upiReq.updatedAt = now;
      }

      for (const participant of [cashUser, upiUser]) {
        if (!participant) continue;
        participant.completedSwaps += 1;
        participant.totalVolumeInr += match.amountInr;
        participant.totalSavedInr += match.estimatedSavedInr;
        participant.updatedAt = now;
      }

      this.addSystemMessage(
        match.id,
        `Swap complete! Both peers retained 100% of ₹${match.amountInr.toLocaleString('en-IN')} — ₹${match.estimatedSavedInr} each saved vs typical 1% shopkeeper commission.`
      );
    }

    match.updatedAt = now;
    this.save();
    return match;
  }

  public cancelMatch(matchId: string, userId: string, reason?: string): Match {
    const match = this.requireParticipantMatch(matchId, userId);
    if (match.status === 'COMPLETED') {
      throw new Error('Completed matches cannot be cancelled');
    }
    const now = new Date().toISOString();
    match.status = 'CANCELLED';
    match.updatedAt = now;

    // Re-open non-simulated requests so the user can immediately match with someone else
    for (const reqId of [match.cashRequestId, match.upiRequestId]) {
      const req = this.getSwapRequestById(reqId);
      if (req && req.status === 'MATCHED') {
        const owner = this.getUserById(req.userId);
        req.status = owner?.isSimulated ? 'OPEN' : 'CANCELLED';
        req.updatedAt = now;
      }
    }

    this.addSystemMessage(
      match.id,
      `Match cancelled${reason ? `: ${reason}` : '.'} No funds were held by CashSwap.`
    );
    this.save();
    return match;
  }

  public submitRating(params: {
    matchId: string;
    raterId: string;
    stars: number;
    tags: string[];
    comment?: string | null;
  }): RatingRecord {
    const match = this.requireParticipantMatch(params.matchId, params.raterId);
    if (match.status !== 'COMPLETED') {
      throw new Error('Ratings can only be submitted after a swap completes');
    }
    const existing = this.data.ratings.find(
      (r) => r.matchId === match.id && r.raterId === params.raterId
    );
    if (existing) throw new Error('You have already rated this peer for this exchange');

    const rateeId = params.raterId === match.cashHolderId ? match.upiHolderId : match.cashHolderId;
    const ratee = this.getUserById(rateeId);
    if (!ratee) throw new Error('Counterparty not found');

    const record: RatingRecord = {
      id: crypto.randomUUID(),
      matchId: match.id,
      raterId: params.raterId,
      rateeId,
      stars: Math.min(5, Math.max(1, Math.round(params.stars))),
      tags: params.tags.slice(0, 5),
      comment: params.comment?.trim() || null,
      createdAt: new Date().toISOString(),
    };
    this.data.ratings.push(record);

    const total = ratee.ratingAvg * ratee.ratingCount + record.stars;
    ratee.ratingCount += 1;
    ratee.ratingAvg = Number((total / ratee.ratingCount).toFixed(2));
    ratee.updatedAt = new Date().toISOString();

    this.save();
    return record;
  }

  public addChatMessage(
    matchId: string,
    senderId: string | null,
    senderName: string,
    body: string,
    kind: 'USER' | 'SYSTEM' = 'USER'
  ): ChatMessage {
    const msg: ChatMessage = {
      id: crypto.randomUUID(),
      matchId,
      senderId,
      senderName,
      body: body.trim().slice(0, 500),
      kind,
      createdAt: new Date().toISOString(),
    };
    this.data.chatMessages.push(msg);
    this.save();
    return msg;
  }

  public addSystemMessage(matchId: string, body: string): ChatMessage {
    return this.addChatMessage(matchId, null, 'CashSwap Shield', body, 'SYSTEM');
  }

  public getMatchMessages(matchId: string): ChatMessage[] {
    return this.data.chatMessages
      .filter((m) => m.matchId === matchId)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  }

  public enrichMatch(match: Match, viewerUserId: string): EnrichedMatch {
    const cashUser = this.getUserById(match.cashHolderId)!;
    const upiUser = this.getUserById(match.upiHolderId)!;
    const isCashHolder = viewerUserId === match.cashHolderId;
    const cashReq = this.getSwapRequestById(match.cashRequestId);

    const payeeUpiId = cashReq?.upiId || cashUser.upiId || null;
    const upiDeepLink =
      payeeUpiId && match.status !== 'CANCELLED'
        ? buildUpiDeepLink({
            payeeVpa: payeeUpiId,
            payeeName: cashUser.displayName,
            amountInr: match.amountInr,
            transactionNote: `CashSwap 1:1 PIN ${match.sessionPin}`,
            transactionRef: `CS${match.id.replace(/-/g, '').slice(0, 14).toUpperCase()}`,
          })
        : null;

    const hasRated = this.data.ratings.some(
      (r) => r.matchId === match.id && r.raterId === viewerUserId
    );

    const showPin = match.status !== 'PENDING_ACCEPTANCE' && match.status !== 'CANCELLED';

    return {
      match: {
        ...match,
        sessionPin: showPin ? match.sessionPin : null,
      },
      myRole: isCashHolder ? 'CASH_HOLDER' : 'UPI_HOLDER',
      cashHolder: toPublicPeer(cashUser),
      upiHolder: toPublicPeer(upiUser),
      counterparty: toPublicPeer(isCashHolder ? upiUser : cashUser),
      payeeUpiId,
      upiDeepLink,
      myAccepted: isCashHolder ? match.cashHolderAccepted : match.upiHolderAccepted,
      counterpartyAccepted: isCashHolder ? match.upiHolderAccepted : match.cashHolderAccepted,
      myConfirmed: isCashHolder ? match.cashHolderConfirmed : match.upiHolderConfirmed,
      counterpartyConfirmed: isCashHolder ? match.upiHolderConfirmed : match.cashHolderConfirmed,
      hasRated,
      messages: this.getMatchMessages(match.id),
    };
  }

  public getPlatformStats() {
    const completed = this.data.matches.filter((m) => m.status === 'COMPLETED');
    const activeOpen = this.data.swapRequests.filter(
      (r) => r.status === 'OPEN' && new Date(r.expiresAt).getTime() > Date.now()
    );
    const totalVolumeInr = completed.reduce((s, m) => s + m.amountInr, 0);
    const totalSavedInr = completed.reduce((s, m) => s + m.estimatedSavedInr * 2, 0);
    return {
      totalUsers: this.data.users.length,
      activeOpenRequests: activeOpen.length,
      cashToUpiOpen: activeOpen.filter((r) => r.mode === 'CASH_TO_UPI').length,
      upiToCashOpen: activeOpen.filter((r) => r.mode === 'UPI_TO_CASH').length,
      completedSwaps: completed.length,
      totalVolumeInr,
      totalSavedInr,
      feeChargedInr: 0,
    };
  }

  private requireParticipantMatch(matchId: string, userId: string): Match {
    const match = this.getMatchById(matchId);
    if (!match) throw new Error('Match not found');
    if (match.cashHolderId !== userId && match.upiHolderId !== userId) {
      throw new Error('You are not a participant in this match');
    }
    return match;
  }
}

export const store = new CashSwapStore();
