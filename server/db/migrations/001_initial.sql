-- THE LAST SYSTEM — Initial Fresh Production PostgreSQL Schema (Migration 001)
-- Target: Fresh, empty Neon Free PostgreSQL database.
-- IMPORTANT: Never migrate or import local server/data/teams-db.json data into production.
-- After running this migration, all gameplay tables must remain empty; only schema_meta row 1 exists.

CREATE TABLE IF NOT EXISTS schema_meta (
  version     INTEGER PRIMARY KEY,
  applied_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  description TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS teams (
  team_id        UUID PRIMARY KEY,
  team_name      VARCHAR(32) NOT NULL,
  team_name_key  VARCHAR(32) NOT NULL UNIQUE,
  data           JSONB NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Stores ONLY SHA-256 hex digest of the opaque session token; never store raw cookie tokens.
CREATE TABLE IF NOT EXISTS sessions (
  token_hash        CHAR(64) PRIMARY KEY,
  team_id           UUID NOT NULL REFERENCES teams(team_id) ON DELETE CASCADE,
  session_id        UUID NOT NULL,
  status            VARCHAR(16) NOT NULL CHECK (status IN ('active', 'ended', 'interrupted')),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_activity_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at        TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_team_id ON sessions(team_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_sessions_team_active ON sessions(team_id) WHERE status = 'active';

-- Shared serverless-safe fixed-window rate limiter (eliminates need for external Redis/Upstash).
CREATE TABLE IF NOT EXISTS rate_limits (
  bucket_key    TEXT PRIMARY KEY,
  window_start  TIMESTAMPTZ NOT NULL,
  request_count INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rate_limits_window_start ON rate_limits(window_start);

INSERT INTO schema_meta (version, description)
VALUES (1, 'Initial fresh schema: schema_meta, teams, sessions, rate_limits')
ON CONFLICT (version) DO NOTHING;
