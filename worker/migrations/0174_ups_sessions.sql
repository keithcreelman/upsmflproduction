-- UPS sign-in tokens (worker/src/ups_session.js; Keith 2026-11-29 "B now"): the 2.0 phone app holds a UPS-only token; MFL's
-- session id is kept here ENCRYPTED (AES-GCM, env.UPS_SESSION_KEY), keyed by the SHA-256 of the token. One row per sign-in;
-- Sign out deletes the row. Each sign-in purges at most 50 expired rows, found through ups_sessions_expires_idx (an index range,
-- not a table scan; #1549 MAT-4). The worker also creates this table and index on first sign-in (ups_session.js SCHEMA_SQL,
-- which tests/ups_session_token.test.mjs keeps identical to this file).
CREATE TABLE IF NOT EXISTS ups_sessions (
  token_hash   TEXT PRIMARY KEY,
  league_id    TEXT NOT NULL,
  franchise_id TEXT NOT NULL,
  mfl_sealed   TEXT NOT NULL,
  created_at   TEXT NOT NULL,
  expires_at   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ups_sessions_expires_idx ON ups_sessions (expires_at);
