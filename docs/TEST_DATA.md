# CashSwap P2P — Two-User Live Test Data & Hosting Guide

Use these two distinct user profiles in **two separate browser windows** (normal + incognito, or two phones) to test the full real-time peer-to-peer **₹2,000 Cash ↔ UPI 1:1 exchange** with zero fees.

---

## Hosting Note (GitHub)

- **GitHub Repository**: Push the entire `CashSwap/` folder to GitHub.
- **Important**: GitHub Pages only hosts static files and **cannot run Node.js / Express / Socket.IO**. To test live after pushing to GitHub:
  - Deploy **`backend/`** on **Render**, **Railway**, or **Fly.io** (set `CORS_ORIGIN` to your frontend URL, `DEV_OTP_MODE=true` for demo testing, `JWT_SECRET` to a random secret).
  - Deploy **`frontend/`** on **Vercel** (connected to your GitHub repo, Root Directory: `frontend`), setting:
    - `NEXT_PUBLIC_API_URL=https://<your-backend-url>`
    - `NEXT_PUBLIC_WS_URL=https://<your-backend-url>`

---

## Two-User Test Data (Complementary Purposes)

| Field | User A — **Cash Holder** (Has Cash, Needs UPI) | User B — **UPI Holder** (Has UPI, Needs Cash) |
|---|---|---|
| **Purpose** | Holds **₹2,000 physical cash** and wants the **full ₹2,000 in their bank via UPI** (avoiding the ₹20 / 1% shopkeeper commission). | Holds **₹2,000 in UPI/bank balance** and needs **₹2,000 physical cash** (to pay the true cash price and avoid hidden MDR markups). |
| **Browser Window** | Window 1 (Regular browser) | Window 2 (Incognito / Private window) |
| **Mobile Number** | `+91 98111 22001` (`9811122001`) | `+91 98111 22002` (`9811122002`) |
| **OTP Code (Dev Mode)** | Shown on screen (or `123456`) | Shown on screen (or `123456`) |
| **Display Name** | `Riya Sharma` | `Vikram Mehta` |
| **Default UPI ID** | `riya.sharma@okaxis` | `vikram.mehta@ybl` |
| **Selected Mode** | **Give Cash → Get UPI** (`CASH_TO_UPI`) | **Give UPI → Get Cash** (`UPI_TO_CASH`) |
| **Exchange Amount** | `₹2,000` | `₹2,000` |
| **Location Preset** | `Connaught Place (New Delhi)` | `Connaught Place (New Delhi)` |
| **Search Radius** | `1,000m` (`1km`) | `1,000m` (`1km`) |
| **Broadcast Note** | `4 crisp ₹500 notes ready near main gate` | `Instant GPay/PhonePe ready, need ₹2,000 cash` |
| **Sample Chat Message** | `Standing by the ATM glass lobby, blue bag.` | `On my way (~2 mins), wearing black jacket.` |
| **Sample 12-Digit UTR** | *(Receives UPI — does not submit UTR)* | `436589012345` |
| **Expected Outcome** | Full **₹2,000** in UPI (**₹20 saved**) | Full **₹2,000** physical cash (**₹20 saved**) |
| **Daily Cap After Swap** | `₹2,000 / ₹5,000` (40% used) | `₹2,000 / ₹5,000` (40% used) |

---

## Step-by-Step Two-User Live Test Script

1. **Sign In Both Users**
   - Window 1 (`/auth`): Verify `9811122001` → OTP `123456` → Name `Riya Sharma` → UPI `riya.sharma@okaxis`.
   - Window 2 (`/auth`): Verify `9811122002` → OTP `123456` → Name `Vikram Mehta` → UPI `vikram.mehta@ybl`.

2. **Broadcast Opposite Liquidity Needs**
   - Window 1 (`Riya`): Mode **Give Cash**, Amount `₹2,000`, Location `Connaught Place`, click **Broadcast Only** *(do NOT click Instant Nearest Match so Riya stays open for Vikram to find instead of matching a demo peer)*.
   - Window 2 (`Vikram`): Mode **Give UPI**, Amount `₹2,000`, Location `Connaught Place`. `Riya Sharma` appears in **Nearest Matching Peers** with **Exact 1:1** badge and distance `0m–50m`. Click **Match 1:1** on Riya's card.

3. **Real-Time Alert & Acceptance**
   - Window 1 (`Riya`) receives an instant **Socket.IO match alert toast** AND a persistent **Active 1:1 Handshake** banner at the top of `/`. Click **Open Handshake Room** → click **Accept 1:1 Swap**.
   - Both windows now reveal the identical **4-digit Shared Session PIN** and suggested **Public Safe-Zone** map route.

4. **Ephemeral Chat & PIN Handshake**
   - Exchange the sample chat messages above and verify instant bidirectional delivery.
   - Enter the wrong PIN once (e.g. `0000`) → confirm red error `"Incorrect 4-digit PIN. 4 attempt(s) remaining."`
   - Enter the exact displayed 4-digit PIN → status switches to **PIN Verified · Pay Now** on both screens simultaneously.

5. **UPI Deep Link, UTR & Dual Confirmation**
   - Window 2 (`Vikram`, UPI Holder) sees the **QR code** + **Open UPI App** button (`upi://pay?pa=riya.sharma@okaxis&...&am=2000.00`).
   - Window 2 enters UTR `436589012345` → clicks **Submit UTR** → Window 1 sees `Peer logged UTR: 436589012345`.
   - Both Window 1 and Window 2 click **Confirm Full ₹2,000 Received**.
   - Both screens celebrate: **1:1 Exchange Complete — 100% Value Retained! Saved ₹20**.

6. **Ratings, Ledger & Daily Cap Check**
   - Both users submit a **5-star** rating with tags.
   - Open **Ledger & Savings** (`/history`) on both windows and verify:
     - `Commission Saved: ₹20`
     - `Total Volume Swapped: ₹2,000`
     - `Daily Safety Cap: 40% (₹2,000 / ₹5,000)`
     - UTR `436589012345` visible in the audit ledger row.

---

## Optional Negative / Security Test Cases

- **Daily Cap Guard**: After the ₹2,000 swap, try broadcasting `₹4,000` with Riya → blocked (`Daily exchange limit reached. Remaining today: ₹3,000`).
- **Invalid UTR Guard**: Try submitting `123` as UTR → rejected (`10–22 character UTR`).
- **PIN Lockout**: On a fresh match, enter a wrong 4-digit PIN **5 times** → handshake locks to `DISPUTED` (`Safety Lock Triggered`).
- **Third-Party Privacy**: Copy the `/match/<id>` URL into a 3rd user account → rejected with `403`.
