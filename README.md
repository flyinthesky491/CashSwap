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

## Uploading to GitHub

The GitHub website's file uploader limits each upload to fewer than 100 files.
This project has 56 files outside generated dependency and build folders, so
you do not need to split the application source into batches. Do not upload
`node_modules/`, `backend/dist/`, or `frontend/.next/`; these are generated
locally and are recreated by installing dependencies and building the project.
The root `.gitignore` excludes them when you use Git, but the browser uploader
does not apply `.gitignore` when you drag files into it.

The recommended approach is to push the project with Git, which does not have
the website uploader's 100-file limit:

```powershell
# Run from the CashSwap project folder, if the GitHub repository is empty.
git init -b main
git add .
git status --short
git commit -m "Initial CashSwap project"
git remote add origin https://github.com/<your-username>/CashSwap.git
git push -u origin main
```

Before committing, check `git status --short` and make sure dependency and
build folders are not listed. If the GitHub repository already has files or
commits, clone it first and copy the project files into that clone instead of
initializing a separate Git history.

If you prefer the website uploader, upload only the project files outside
`node_modules/`, `backend/dist/`, and `frontend/.next/`. Then install the
dependencies and build outputs as described below.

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

## Hosting on a Docker VPS

The Compose stack runs the web app, API, PostgreSQL/PostGIS, and Redis. To deploy
it on a VPS, install Docker Engine and the Docker Compose plugin, clone this
repository on the server, and create a private environment file:

```bash
git clone https://github.com/flyinthesky491/CashSwap.git
cd CashSwap
cp .env.example .env
```

Edit `.env` on the VPS. Set `JWT_SECRET` and `POSTGRES_PASSWORD` to different
random hexadecimal values (for example, generate each with `openssl rand -hex
32`). Hexadecimal avoids special-character issues in the PostgreSQL connection
URL. Set `CORS_ORIGIN` to the exact public web origin, and set both
`NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_WS_URL` to the public API origin. For
example, use `https://cashswap.example.com` for the web origin and
`https://api.cashswap.example.com` for both API values. These frontend URLs are
baked into the image at build time, so rebuild after changing them.

The app currently has **demo OTP only**; no SMS provider is integrated. With
`DEV_OTP_MODE=true`, the API reveals generated OTPs and accepts the universal
test code `123456`. This is for demonstrations only, not for real users or
transactions. Setting it to `false` does not send SMS, so users cannot complete
phone verification until an SMS provider is integrated.

Start and check the stack:

```bash
docker compose up --build -d
docker compose ps
docker compose logs --tail=100
```

The web app and API bind only to VPS loopback ports `3000` and `4000`;
PostgreSQL also binds to loopback, and Redis is not published to the host. Put
a TLS reverse proxy such as Caddy or Nginx in front of the web and API ports.
Point the web hostname to port `3000` and the API hostname to port `4000`, and
allow HTTPS/WebSocket traffic for the API hostname. Configure DNS and the VPS
firewall to expose only the proxy's HTTP/HTTPS ports, not the app or database
ports. Application JSON data, PostgreSQL, and Redis use named Docker volumes;
do not use `docker compose down -v` unless you intend to delete that data.

For local Docker testing, keep the example localhost URLs in `.env`, then open
`http://localhost:3000`. Never commit the real `.env` file.

---

## Documentation

- [System Architecture & Diagrams](docs/ARCHITECTURE.md)
- [REST & Socket.IO API Specification](docs/API.md)
- [PostGIS Database Schema](database/schema.sql)
