# CashSwap P2P

**Hyperlocal Peer-to-Peer Cash & UPI/Online Liquidity Exchange Web Application**  
*Eliminating informal cash-to-UPI / UPI-to-cash conversion commissions & hidden MDR price markups via direct, zero-fee 1:1 peer matching.*

---

## Key Features

- **Bidirectional 1:1 Liquidity Matching**: Toggle effortlessly between **Give Cash → Get UPI** and **Give UPI → Get Cash** at exact parity (`₹2,000 ↔ ₹2,000`, `₹0` platform fee). The platform never holds user funds.
- **Hyperlocal Nearest-Peer Radar**: Interactive Leaflet / OpenStreetMap map with configurable walking radius (200m–2km), GeoHash indexing, Haversine distance ranking, trust score weighting, and live Socket.IO updates.
- **Trust-Verified 4-Digit PIN Handshake**: Phone OTP verification, public safe-zone meetup suggestions (Metro Gate, ATM Lobby, Market Entrance, Campus Courtyard, Bank Branch), ephemeral Socket.IO chat, unique 4-digit session PIN verification, and attempt lockout protection.
- **NPCI UPI Deep Link & UTR Audit Trail**: One-tap `upi://pay` launcher on mobile plus scannable QR code on desktop, 12-digit UTR logging, dual-party `"Confirm Full ₹X Received"`, daily safety cap (`₹5,000/day`), and post-swap star ratings.
- **Zero-Setup Local Mode + Production PostGIS/Redis**: Works immediately with `npm run dev` using a persistent GeoHash-indexed JSON engine, and ships full `docker-compose.yml` + `database/schema.sql` for PostgreSQL 16/PostGIS + Redis 7 deployment.

---

## Project Structure

```
CashSwap/
├── backend/              # Node.js, Express, Socket.IO, TypeScript matching engine & API
│   ├── src/
│   │   ├── db/           # Unified store + optional PostGIS/Redis adapter
│   │   ├── middleware/   # JWT auth middleware
│   │   ├── routes/       # auth, swaps, matches, meta REST routes
│   │   ├── socket/       # Real-time match notifications & ephemeral chat
│   │   └── utils/        # GeoHash, Haversine, matching score, UPI deep-link builder
│   └── tests/            # Automated multi-user proximity & handshake tests
├── frontend/             # Next.js 15 (React 19, TypeScript, Tailwind CSS v4) PWA
│   ├── public/           # PWA manifest.json, sw.js, icon.svg
│   └── src/
│       ├── app/          # /, /auth, /match/[id], /history
│       ├── components/   # SwapMap, ModeToggle, SavingsBanner, UpiQrCard, Navbar
│       ├── context/      # AppContext (Auth, Socket.IO, GPS location, Toasts)
│       └── lib/          # Typed API client, formatting, shared types
├── database/
│   └── schema.sql        # Full PostgreSQL 16 + PostGIS schema with GiST indexes
├── docs/
│   ├── ARCHITECTURE.md   # Mermaid architecture, sequence, state & ER diagrams
│   └── API.md            # Complete REST & Socket.IO event specifications
└── docker-compose.yml    # Full stack deployment (PostGIS + Redis + API + Web)
```

---

## Quick Start (Zero-Setup Local Mode)

Requires **Node.js v20+**. No Docker or external API keys required!

```bash
# 1. Install root, backend & frontend dependencies
npm install
npm run install:all

# 2. Run automated matching & handshake test suite
npm test

# 3. Start backend (port 4000) and frontend PWA (port 3000) together
npm run dev
```

Open **http://localhost:3000** in your browser.

### Testing the Full 1:1 Swap Flow

1. **Verify Phone**: Click **Verify Phone**, enter any 10-digit number. In dev mode, the UI displays the generated 6-digit OTP (universal test code: `123456`).
2. **Solo Demo Mode**: Choose **Give Cash → Get UPI**, select **₹2,000**, and click **Instant Nearest Match** to match with a nearby demo peer (`Aarav Verma`, ~170m away).
   - Walk through: **4-Digit PIN Verification** → **Cash/UPI Check** → **Confirm Full ₹2,000 Received** → **Star Rating** → check **Ledger & Savings** (`₹20` saved!).
3. **True Two-Peer Real-Time Test**: Open a second incognito window at `http://localhost:3000`, verify with a *different* phone number, pick the opposite mode (**Give UPI → Get Cash**, `₹2,000`), and watch Socket.IO connect both windows in real time with live chat, UPI deep-link QR, UTR logging, and dual confirmation!

---

## Optional Production Stack (Docker + PostGIS + Redis)

```bash
docker compose up --build
```

Services started:
- **PostgreSQL 16 + PostGIS** (`5432`) initialized with `database/schema.sql`
- **Redis 7** (`6379`) for GeoHash active-listing indexing
- **Backend API** (`4000`)
- **Frontend PWA** (`3000`)

---

## Documentation

- [System Architecture & Diagrams](docs/ARCHITECTURE.md)
- [REST & Socket.IO API Specification](docs/API.md)
- [PostGIS Database Schema](database/schema.sql)
