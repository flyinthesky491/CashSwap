# CashSwap P2P — System Architecture

## 1. High-Level Architecture

```mermaid
flowchart LR
    subgraph Clients["Mobile-First PWA Clients (Next.js)"]
        PeerA["Peer A: Has Cash / Needs UPI"]
        PeerB["Peer B: Has UPI / Needs Cash"]
    end

    subgraph RealtimeAPI["Node.js + Express + Socket.IO Server"]
        REST["REST API (Auth, Swaps, Matches, Meta)"]
        WS["Socket.IO Real-Time Hub"]
        Matcher["Nearest-Peer Matching Engine"]
        PIN["4-Digit PIN & Handshake State Machine"]
    end

    subgraph DataLayer["Spatial & Audit Storage"]
        PG["PostgreSQL 16 + PostGIS (GiST Index)"]
        Redis["Redis 7 (GeoHash Live Listings)"]
        Local["Zero-Setup Persistent GeoHash Store"]
    end

    subgraph External["Direct P2P Settlement (Zero Funds Held)"]
        OSM["OpenStreetMap / Carto Tiles"]
        UPI["NPCI upi://pay Deep Link (Bank-to-Bank)"]
    end

    PeerA <-->|HTTPS + JWT| REST
    PeerB <-->|HTTPS + JWT| REST
    PeerA <-->|WebSocket| WS
    PeerB <-->|WebSocket| WS
    REST --> Matcher
    REST --> PIN
    Matcher --> Redis
    Matcher --> PG
    Matcher -.->|Dev Fallback| Local
    WS --> PeerA
    WS --> PeerB
    PeerA -->|Map Tiles| OSM
    PeerB -->|Direct ₹2,000 UPI| UPI
```

## 2. 1:1 Swap Handshake Sequence

```mermaid
sequenceDiagram
    actor A as Peer A (Has ₹2,000 Cash)
    participant S as CashSwap Server
    actor B as Peer B (Has ₹2,000 UPI)

    A->>S: POST /api/swaps/broadcast (CASH_TO_UPI, ₹2,000, GPS)
    B->>S: POST /api/swaps/broadcast (UPI_TO_CASH, ₹2,000, GPS)
    S->>S: GeoHash + Haversine rank (distance 50%, trust 25%, exact amount 20%, freshness 5%)
    S-->>A: Socket match:created (Peer B + Safe Zone)
    S-->>B: Socket match:created (Peer A + Safe Zone)
    A->>S: POST /api/matches/:id/accept
    B->>S: POST /api/matches/:id/accept
    S-->>A: Status ACCEPTED + 4-digit PIN + Ephemeral Chat
    S-->>B: Status ACCEPTED + 4-digit PIN + Ephemeral Chat
    Note over A,B: Meet in person at public safe zone
    A->>S: POST /api/matches/:id/verify-pin (PIN)
    S-->>B: Status PIN_VERIFIED
    B->>A: Hands off ₹2,000 via NPCI upi://pay deep link
    A->>B: Hands over ₹2,000 physical cash
    B->>S: POST /api/matches/:id/upi-utr (12-digit UTR)
    A->>S: POST /api/matches/:id/confirm
    B->>S: POST /api/matches/:id/confirm
    S-->>A: COMPLETED — ₹20 saved (1% cut eliminated)
    S-->>B: COMPLETED — ₹20 saved (1% cut eliminated)
```

## 3. Match State Machine

```mermaid
stateDiagram-v2
    [*] --> PENDING_ACCEPTANCE
    PENDING_ACCEPTANCE --> ACCEPTED: Both peers accept
    PENDING_ACCEPTANCE --> CANCELLED: Peer cancels
    ACCEPTED --> PIN_VERIFIED: Correct 4-digit PIN
    ACCEPTED --> DISPUTED: Max PIN attempts (5)
    ACCEPTED --> CANCELLED: Peer cancels
    PIN_VERIFIED --> UPI_INITIATED: UPI holder logs UTR
    PIN_VERIFIED --> COMPLETED: Both confirm receipt
    UPI_INITIATED --> COMPLETED: Both confirm receipt
    COMPLETED --> [*]
    CANCELLED --> [*]
    DISPUTED --> [*]
```

## 4. Matching Score Formula

Each opposite-mode `OPEN` peer within the search radius receives a 0–100 composite score:

- **Walking Proximity (0–50 pts):** `(1 - min(1, distanceM / maxRadiusM)) * 50`
- **Trust & Reliability (0–25 pts):** Normalized 1–5★ peer rating plus experience bonus from completed swaps
- **Amount Parity (0–20 pts):** `20` for exact 1:1 amount match, `12` within ₹200, `6` within ₹500
- **Listing Freshness (0–5 pts):** Decays gently from `5` pts over listing age
