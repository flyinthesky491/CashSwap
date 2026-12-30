# CashSwap P2P — REST & WebSocket API Specification

Base URL (local): `http://localhost:4000`  
Authentication: `Authorization: Bearer <JWT>`

## Meta & Utility Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `GET` | `/api/meta/health` | Public | Server status & active spatial engine (`POSTGIS_REDIS` or `LOCAL_GEOHASH_STORE`). |
| `GET` | `/api/meta/stats` | Public | Platform-wide live peers, completed swaps, volume, and total fees saved. |
| `GET` | `/api/meta/safe-zones?lat=&lng=` | Public | Returns nearby public safe-zone meetup landmarks. |
| `GET` | `/api/meta/savings-calculator?amount=2000` | Public | Compares CashSwap `₹0` fee vs `1%` shopkeeper cut and `1.5%` MDR markup. |

## Authentication (Phone OTP + JWT)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `POST` | `/api/auth/otp/send` | Public | Generates a 6-digit OTP for `{ phone }`. Returns `devOtp` in dev mode. |
| `POST` | `/api/auth/otp/verify` | Public | Verifies `{ phone, code, displayName?, upiId? }` and returns `{ token, user }`. |
| `GET` | `/api/auth/me` | JWT | Current user profile, `dailyUsedInr`, and active `OPEN` swap request. |
| `PATCH` | `/api/auth/me` | JWT | Updates `displayName` or default `upiId`. |

## Swaps & Hyperlocal Discovery

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `GET` | `/api/swaps/nearby?lat=&lng=&radiusM=&mode=&amountInr=` | Optional | Lists active radar board and ranked opposite-mode candidates. |
| `POST` | `/api/swaps/seed-area` | Public | Re-centers demo campus/market peers around `{ latitude, longitude }`. |
| `POST` | `/api/swaps/broadcast` | JWT | Broadcasts a new `CASH_TO_UPI` or `UPI_TO_CASH` request; enforces daily cap (`₹5,000`). Supports `autoMatchNearest: true`. |
| `GET` | `/api/swaps/mine` | JWT | Fetches the caller's open request and daily cap usage. |
| `DELETE` | `/api/swaps/:id` | JWT | Cancels an `OPEN` swap request. |

## Matches & 4-Digit PIN Handshake

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `GET` | `/api/matches` | JWT | Lists all active and historical matches for the signed-in peer. |
| `POST` | `/api/matches` | JWT | Creates a match between `{ myRequestId, targetRequestId }`. |
| `GET` | `/api/matches/:id` | JWT | Enriched match view with `upiDeepLink`, safe zone, chat history, and PIN (when accepted). |
| `POST` | `/api/matches/:id/accept` | JWT | Accepts a pending meetup request. |
| `POST` | `/api/matches/:id/verify-pin` | JWT | Verifies `{ pin: "1234" }` (max 5 attempts before safety lock). |
| `POST` | `/api/matches/:id/upi-utr` | JWT | UPI Holder logs 10–22 char NPCI `{ utr }`. |
| `POST` | `/api/matches/:id/confirm` | JWT | Confirms full 1:1 receipt. Completes swap atomically when both confirm. |
| `POST` | `/api/matches/:id/cancel` | JWT | Cancels an active match before completion. |
| `POST` | `/api/matches/:id/rate` | JWT | Submits post-swap reliability rating (`stars`, `tags`, `comment`). |

## Socket.IO Events

Connect with `auth: { token }` for user-scoped events.

| Direction | Event | Payload | Description |
|-----------|-------|---------|-------------|
| Client → Server | `match:join` | `matchId: string` | Joins a match's ephemeral chat & status room. |
| Client → Server | `chat:send` | `{ matchId, body }` | Sends an ephemeral message to the matched peer. |
| Server → Client | `board:refresh` | `{ at }` | Signals nearby radar clients to re-query live listings. |
| Server → Client | `match:created` | `{ matchId, data }` | Instant match alert sent to both paired peers. |
| Server → Client | `match:updated` | `{ matchId, data }` | Pushes live handshake transitions (accept, PIN, UTR, confirm, complete). |
| Server → Client | `chat:message` | `ChatMessage` | Real-time ephemeral chat or CashSwap Shield system message. |
