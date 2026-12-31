export type SwapMode = 'CASH_TO_UPI' | 'UPI_TO_CASH';

export type SwapStatus = 'OPEN' | 'MATCHED' | 'COMPLETED' | 'CANCELLED' | 'EXPIRED';

export type MatchStatus =
  | 'PENDING_ACCEPTANCE'
  | 'ACCEPTED'
  | 'PIN_VERIFIED'
  | 'UPI_INITIATED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'DISPUTED';

export interface User {
  id: string;
  phone: string;
  displayName: string;
  upiId: string | null;
  isPhoneVerified: boolean;
  ratingAvg: number;
  ratingCount: number;
  completedSwaps: number;
  totalVolumeInr: number;
  totalSavedInr: number;
  dailyLimitInr: number;
  isSimulated: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SwapRequest {
  id: string;
  userId: string;
  mode: SwapMode;
  amountInr: number;
  note: string | null;
  upiId: string | null;
  latitude: number;
  longitude: number;
  geohash: string;
  landmarkLabel: string | null;
  radiusM: number;
  status: SwapStatus;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface SafeZone {
  id: string;
  name: string;
  category: 'METRO' | 'ATM_LOBBY' | 'MARKET_GATE' | 'CAMPUS' | 'BANK_BRANCH';
  latitude: number;
  longitude: number;
  safetyTip: string;
  is24x7: boolean;
}

export interface PublicPeerSummary {
  id: string;
  displayName: string;
  ratingAvg: number;
  ratingCount: number;
  completedSwaps: number;
  isPhoneVerified: boolean;
  isSimulated: boolean;
}

export interface NearbyBoardItem {
  request: SwapRequest;
  peer: PublicPeerSummary;
  distanceM: number;
  walkingMinutes: number;
}

export interface NearbySwapCandidate {
  request: SwapRequest;
  peer: PublicPeerSummary;
  distanceM: number;
  walkingMinutes: number;
  amountDiffInr: number;
  exactAmountMatch: boolean;
  matchScore: number;
  estimatedSavedInr: number;
  suggestedSafeZone: SafeZone;
}

export interface Match {
  id: string;
  cashHolderId: string;
  upiHolderId: string;
  cashRequestId: string;
  upiRequestId: string;
  amountInr: number;
  feeInr: 0;
  estimatedSavedInr: number;
  distanceM: number;
  walkingMinutes: number;
  matchScore: number;
  status: MatchStatus;
  safeZone: SafeZone;
  sessionPin: string | null;
  pinAttempts: number;
  cashHolderAccepted: boolean;
  upiHolderAccepted: boolean;
  pinVerifiedAt: string | null;
  upiUtr: string | null;
  upiSubmittedAt: string | null;
  cashHolderConfirmed: boolean;
  upiHolderConfirmed: boolean;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  matchId: string;
  senderId: string | null;
  senderName: string;
  body: string;
  kind: 'USER' | 'SYSTEM';
  createdAt: string;
}

export interface EnrichedMatch {
  match: Match;
  myRole: 'CASH_HOLDER' | 'UPI_HOLDER';
  cashHolder: PublicPeerSummary;
  upiHolder: PublicPeerSummary;
  counterparty: PublicPeerSummary;
  payeeUpiId: string | null;
  upiDeepLink: string | null;
  myAccepted: boolean;
  counterpartyAccepted: boolean;
  myConfirmed: boolean;
  counterpartyConfirmed: boolean;
  hasRated: boolean;
  messages: ChatMessage[];
}

export interface PlatformStats {
  totalUsers: number;
  activeOpenRequests: number;
  cashToUpiOpen: number;
  upiToCashOpen: number;
  completedSwaps: number;
  totalVolumeInr: number;
  totalSavedInr: number;
  feeChargedInr: number;
  spatialEngine: string;
  dailyLimitInr: number;
}

export interface LocationPreset {
  id: string;
  label: string;
  city: string;
  lat: number;
  lng: number;
}

export const LOCATION_PRESETS: LocationPreset[] = [
  { id: 'cp', label: 'Connaught Place', city: 'New Delhi', lat: 28.6315, lng: 77.2167 },
  { id: 'indiranagar', label: 'Indiranagar 100ft Rd', city: 'Bengaluru', lat: 12.9719, lng: 77.6412 },
  { id: 'bandra', label: 'Bandra Linking Rd', city: 'Mumbai', lat: 19.0607, lng: 72.8362 },
  { id: 'iitb', label: 'Campus Main Gate', city: 'Powai, Mumbai', lat: 19.1297, lng: 72.9154 },
];
