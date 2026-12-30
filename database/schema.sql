-- =============================================================================
-- CashSwap P2P — PostgreSQL 16 + PostGIS Production Schema
-- Hyperlocal Peer-to-Peer Cash & UPI/Online Liquidity Exchange
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. Users & Trust Profiles
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone             VARCHAR(20) UNIQUE NOT NULL,
    display_name      VARCHAR(80) NOT NULL,
    upi_id            VARCHAR(120),
    is_phone_verified BOOLEAN NOT NULL DEFAULT TRUE,
    rating_avg        NUMERIC(3, 2) NOT NULL DEFAULT 5.00 CHECK (rating_avg >= 1 AND rating_avg <= 5),
    rating_count      INTEGER NOT NULL DEFAULT 0,
    completed_swaps   INTEGER NOT NULL DEFAULT 0,
    total_volume_inr  INTEGER NOT NULL DEFAULT 0,
    total_saved_inr   INTEGER NOT NULL DEFAULT 0,
    daily_limit_inr   INTEGER NOT NULL DEFAULT 5000,
    is_simulated      BOOLEAN NOT NULL DEFAULT FALSE,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone);

-- -----------------------------------------------------------------------------
-- 2. Swap Requests (Active Geo-Indexed Broadcasts)
-- -----------------------------------------------------------------------------
DO $$ BEGIN
    CREATE TYPE swap_mode AS ENUM ('CASH_TO_UPI', 'UPI_TO_CASH');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE swap_status AS ENUM ('OPEN', 'MATCHED', 'COMPLETED', 'CANCELLED', 'EXPIRED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS swap_requests (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    mode           swap_mode NOT NULL,
    amount_inr     INTEGER NOT NULL CHECK (amount_inr >= 100 AND amount_inr <= 5000),
    note           VARCHAR(200),
    upi_id         VARCHAR(120),
    location       GEOGRAPHY(Point, 4326) NOT NULL,
    latitude       DOUBLE PRECISION NOT NULL,
    longitude      DOUBLE PRECISION NOT NULL,
    geohash        VARCHAR(12) NOT NULL,
    landmark_label VARCHAR(160),
    radius_m       INTEGER NOT NULL DEFAULT 1000 CHECK (radius_m >= 100 AND radius_m <= 5000),
    status         swap_status NOT NULL DEFAULT 'OPEN',
    expires_at     TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '45 minutes'),
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Sub-second nearest-neighbor radius queries via GiST spatial index
CREATE INDEX IF NOT EXISTS idx_swap_requests_location ON swap_requests USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_swap_requests_open_mode ON swap_requests(status, mode, amount_inr);
CREATE INDEX IF NOT EXISTS idx_swap_requests_geohash ON swap_requests(geohash);
CREATE INDEX IF NOT EXISTS idx_swap_requests_user ON swap_requests(user_id);

-- -----------------------------------------------------------------------------
-- 3. Public Safe-Zone Meetups
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS safe_zones (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name       VARCHAR(140) NOT NULL,
    category   VARCHAR(40) NOT NULL, -- 'METRO', 'ATM_LOBBY', 'MARKET_GATE', 'CAMPUS', 'BANK_BRANCH'
    location   GEOGRAPHY(Point, 4326) NOT NULL,
    latitude   DOUBLE PRECISION NOT NULL,
    longitude  DOUBLE PRECISION NOT NULL,
    safety_tip VARCHAR(220) NOT NULL,
    is_24x7    BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_safe_zones_location ON safe_zones USING GIST (location);

-- -----------------------------------------------------------------------------
-- 4. Matches & 4-Digit PIN Handshake State Machine
-- -----------------------------------------------------------------------------
DO $$ BEGIN
    CREATE TYPE match_status AS ENUM (
        'PENDING_ACCEPTANCE',
        'ACCEPTED',
        'PIN_VERIFIED',
        'UPI_INITIATED',
        'COMPLETED',
        'CANCELLED',
        'DISPUTED'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS matches (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cash_holder_id          UUID NOT NULL REFERENCES users(id),
    upi_holder_id           UUID NOT NULL REFERENCES users(id),
    cash_request_id         UUID NOT NULL REFERENCES swap_requests(id),
    upi_request_id          UUID NOT NULL REFERENCES swap_requests(id),
    amount_inr              INTEGER NOT NULL CHECK (amount_inr > 0),
    fee_inr                 INTEGER NOT NULL DEFAULT 0 CHECK (fee_inr = 0), -- Enforces zero-fee 1:1 parity
    estimated_saved_inr     INTEGER NOT NULL,
    distance_m              INTEGER NOT NULL,
    walking_minutes         INTEGER NOT NULL,
    match_score             NUMERIC(5, 2) NOT NULL,
    status                  match_status NOT NULL DEFAULT 'PENDING_ACCEPTANCE',
    safe_zone_name          VARCHAR(140) NOT NULL,
    safe_zone_category      VARCHAR(40) NOT NULL,
    safe_zone_lat           DOUBLE PRECISION NOT NULL,
    safe_zone_lng           DOUBLE PRECISION NOT NULL,
    session_pin             CHAR(4) NOT NULL,
    pin_attempts            INTEGER NOT NULL DEFAULT 0,
    cash_holder_accepted    BOOLEAN NOT NULL DEFAULT FALSE,
    upi_holder_accepted     BOOLEAN NOT NULL DEFAULT FALSE,
    pin_verified_at         TIMESTAMPTZ,
    upi_utr                 VARCHAR(32),
    upi_submitted_at        TIMESTAMPTZ,
    cash_holder_confirmed   BOOLEAN NOT NULL DEFAULT FALSE,
    upi_holder_confirmed    BOOLEAN NOT NULL DEFAULT FALSE,
    completed_at            TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT different_peers CHECK (cash_holder_id <> upi_holder_id)
);

CREATE INDEX IF NOT EXISTS idx_matches_cash_holder ON matches(cash_holder_id);
CREATE INDEX IF NOT EXISTS idx_matches_upi_holder ON matches(upi_holder_id);
CREATE INDEX IF NOT EXISTS idx_matches_status ON matches(status);

-- -----------------------------------------------------------------------------
-- 5. Ephemeral Match Chat Messages
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS chat_messages (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    match_id    UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
    sender_id   UUID REFERENCES users(id),
    sender_name VARCHAR(80) NOT NULL,
    body        VARCHAR(500) NOT NULL,
    kind        VARCHAR(20) NOT NULL DEFAULT 'USER', -- 'USER' | 'SYSTEM'
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_match ON chat_messages(match_id, created_at);

-- -----------------------------------------------------------------------------
-- 6. Peer Reliability Ratings
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ratings (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    match_id   UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
    rater_id   UUID NOT NULL REFERENCES users(id),
    ratee_id   UUID NOT NULL REFERENCES users(id),
    stars      INTEGER NOT NULL CHECK (stars >= 1 AND stars <= 5),
    tags       TEXT[] NOT NULL DEFAULT '{}',
    comment    VARCHAR(240),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (match_id, rater_id)
);

-- -----------------------------------------------------------------------------
-- 7. Sample PostGIS Nearest-Peer Query Reference
-- -----------------------------------------------------------------------------
-- Find the 5 closest opposite-mode OPEN swap requests within 1,000 meters:
--
-- SELECT sr.*,
--        u.display_name, u.rating_avg, u.completed_swaps,
--        ST_Distance(sr.location, ST_SetSRID(ST_MakePoint($lon, $lat), 4326)::geography) AS distance_m
-- FROM swap_requests sr
-- JOIN users u ON u.id = sr.user_id
-- WHERE sr.status = 'OPEN'
--   AND sr.mode = $opposite_mode
--   AND sr.expires_at > NOW()
--   AND ST_DWithin(sr.location, ST_SetSRID(ST_MakePoint($lon, $lat), 4326)::geography, $radius_m)
-- ORDER BY distance_m ASC, u.rating_avg DESC
-- LIMIT 5;
