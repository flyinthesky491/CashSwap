import assert from 'node:assert/strict';
import test from 'node:test';
import { CashSwapStore } from '../src/db/store';
import {
  encodeGeoHash,
  estimateWalkingMinutes,
  haversineDistanceM,
  offsetCoords,
} from '../src/utils/geo';
import { calculateCommissionSaved, computeMatchScore } from '../src/utils/matching';
import { buildUpiDeepLink, isValidUpiId, isValidUtr } from '../src/utils/upi';

const BASE_LAT = 28.6315;
const BASE_LNG = 77.2167;

test('Geo utilities compute accurate Haversine distance, walking ETA & GeoHash', () => {
  const nearby = offsetCoords(BASE_LAT, BASE_LNG, 200, 0);
  const dist = haversineDistanceM(BASE_LAT, BASE_LNG, nearby.latitude, nearby.longitude);
  assert.ok(dist >= 195 && dist <= 205, `Expected ~200m, got ${dist}m`);
  assert.equal(estimateWalkingMinutes(dist), 3);

  const hashA = encodeGeoHash(BASE_LAT, BASE_LNG, 7);
  const hashB = encodeGeoHash(nearby.latitude, nearby.longitude, 7);
  assert.equal(hashA.length, 7);
  assert.equal(hashA.slice(0, 5), hashB.slice(0, 5), 'Nearby points share coarse GeoHash prefix');
});

test('UPI deep-link builder & validators follow NPCI standards', () => {
  assert.equal(isValidUpiId('aarav.verma@okaxis'), true);
  assert.equal(isValidUpiId('not-a-upi-id'), false);
  assert.equal(isValidUtr('436512345678'), true);
  assert.equal(isValidUtr('123'), false);

  const link = buildUpiDeepLink({
    payeeVpa: 'sagar@okaxis',
    payeeName: 'Sagar',
    amountInr: 2000,
    transactionNote: 'CashSwap 1:1',
    transactionRef: 'CS1234567890',
  });
  assert.ok(link.startsWith('upi://pay?'));
  assert.ok(link.includes('am=2000.00'));
  assert.ok(link.includes('cu=INR'));
  assert.ok(link.includes('pa=sagar%40okaxis'));
});

test('Savings calculation eliminates 1% shopkeeper commission (₹20 per ₹2,000)', () => {
  assert.equal(calculateCommissionSaved(2000), 20);
  assert.equal(calculateCommissionSaved(500), 5);
  assert.equal(calculateCommissionSaved(5000), 50);

  const closeScore = computeMatchScore({
    distanceM: 120,
    maxRadiusM: 1000,
    ratingAvg: 4.9,
    completedSwaps: 15,
    amountDiffInr: 0,
    createdAtIso: new Date().toISOString(),
  });
  const farScore = computeMatchScore({
    distanceM: 900,
    maxRadiusM: 1000,
    ratingAvg: 4.2,
    completedSwaps: 1,
    amountDiffInr: 500,
    createdAtIso: new Date().toISOString(),
  });
  assert.ok(closeScore > farScore, 'Closer exact-amount trusted peer must outrank farther peer');
});

test('Full end-to-end two-peer matching, PIN handshake, UTR, dual confirmation & rating', () => {
  const store = new CashSwapStore(null); // Isolated in-memory store for deterministic test

  const peerA = store.upsertVerifiedUser('+919800000001', 'Cash Holder A', 'a@okaxis');
  const peerB = store.upsertVerifiedUser('+919800000002', 'UPI Holder B', 'b@ybl');

  const locB = offsetCoords(BASE_LAT, BASE_LNG, 150, 90);
  const reqA = store.createSwapRequest({
    userId: peerA.id,
    mode: 'CASH_TO_UPI',
    amountInr: 2000,
    latitude: BASE_LAT,
    longitude: BASE_LNG,
    radiusM: 1000,
    upiId: 'a@okaxis',
  });
  const reqB = store.createSwapRequest({
    userId: peerB.id,
    mode: 'UPI_TO_CASH',
    amountInr: 2000,
    latitude: locB.latitude,
    longitude: locB.longitude,
    radiusM: 1000,
  });

  // Peer A discovers Peer B as a ranked opposite-mode candidate
  const candidates = store.findNearbyCandidates({
    userId: peerA.id,
    mode: reqA.mode,
    amountInr: reqA.amountInr,
    latitude: reqA.latitude,
    longitude: reqA.longitude,
    radiusM: 1000,
    exactAmountOnly: true,
  });
  assert.ok(candidates.some((c) => c.request.id === reqB.id));

  // Match creation & acceptance
  const match = store.createMatchFromRequests(reqA.id, reqB.id, peerA.id);
  assert.equal(match.feeInr, 0);
  assert.equal(match.amountInr, 2000);
  assert.equal(match.estimatedSavedInr, 20);
  assert.equal(match.status, 'PENDING_ACCEPTANCE');

  // Cannot verify PIN before both peers accept
  assert.throws(() => store.verifyMatchPin(match.id, peerA.id, match.sessionPin));

  store.acceptMatch(match.id, peerB.id);
  assert.equal(store.getMatchById(match.id)!.status, 'ACCEPTED');

  // Wrong PIN increments attempts & fails
  const wrongPin = match.sessionPin === '0000' ? '1111' : '0000';
  assert.throws(() => store.verifyMatchPin(match.id, peerA.id, wrongPin));
  assert.equal(store.getMatchById(match.id)!.pinAttempts, 1);

  // Correct 4-digit PIN unlocks settlement
  store.verifyMatchPin(match.id, peerA.id, match.sessionPin);
  assert.equal(store.getMatchById(match.id)!.status, 'PIN_VERIFIED');

  // Only UPI holder can submit UTR
  assert.throws(() => store.submitUpiUtr(match.id, peerA.id, '436512345678'));
  store.submitUpiUtr(match.id, peerB.id, '436512345678');
  assert.equal(store.getMatchById(match.id)!.status, 'UPI_INITIATED');

  // Dual confirmation settles swap atomically
  store.confirmReceived(match.id, peerA.id);
  assert.equal(store.getMatchById(match.id)!.status, 'UPI_INITIATED');
  store.confirmReceived(match.id, peerB.id);
  assert.equal(store.getMatchById(match.id)!.status, 'COMPLETED');

  // Verify savings & swap counters updated
  assert.equal(store.getUserById(peerA.id)!.totalSavedInr, 20);
  assert.equal(store.getUserById(peerB.id)!.totalSavedInr, 20);
  assert.equal(store.getUserById(peerA.id)!.completedSwaps, 1);

  // Daily cap enforces ₹5,000/day limit (used 2000, trying 3500 should throw)
  assert.throws(() =>
    store.createSwapRequest({
      userId: peerA.id,
      mode: 'CASH_TO_UPI',
      amountInr: 3500,
      latitude: BASE_LAT,
      longitude: BASE_LNG,
    })
  );

  // Rating updates peer reputation
  store.submitRating({ matchId: match.id, raterId: peerA.id, stars: 4, tags: ['On time'] });
  assert.equal(store.getUserById(peerB.id)!.ratingCount, 1);
  assert.equal(store.getUserById(peerB.id)!.ratingAvg, 4);
  // Duplicate rating blocked
  assert.throws(() =>
    store.submitRating({ matchId: match.id, raterId: peerA.id, stars: 5, tags: ['On time'] })
  );
});

test('5th consecutive wrong PIN locks handshake to DISPUTED immediately', () => {
  const store = new CashSwapStore(null);
  const peerA = store.upsertVerifiedUser('+919800000011', 'Peer X', 'x@okaxis');
  const peerB = store.upsertVerifiedUser('+919800000012', 'Peer Y', 'y@ybl');
  const locB = offsetCoords(BASE_LAT, BASE_LNG, 100, 50);

  const reqA = store.createSwapRequest({
    userId: peerA.id,
    mode: 'CASH_TO_UPI',
    amountInr: 500,
    latitude: BASE_LAT,
    longitude: BASE_LNG,
  });
  const reqB = store.createSwapRequest({
    userId: peerB.id,
    mode: 'UPI_TO_CASH',
    amountInr: 500,
    latitude: locB.latitude,
    longitude: locB.longitude,
  });
  const match = store.createMatchFromRequests(reqA.id, reqB.id, peerA.id);
  store.acceptMatch(match.id, peerB.id);

  const wrongPin = match.sessionPin === '0000' ? '9999' : '0000';
  for (let i = 0; i < 4; i++) {
    assert.throws(() => store.verifyMatchPin(match.id, peerA.id, wrongPin));
    assert.equal(store.getMatchById(match.id)!.status, 'ACCEPTED');
  }
  // 5th wrong attempt immediately locks the handshake
  assert.throws(() => store.verifyMatchPin(match.id, peerA.id, wrongPin));
  assert.equal(store.getMatchById(match.id)!.status, 'DISPUTED');
});
