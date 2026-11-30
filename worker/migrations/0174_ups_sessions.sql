-- UPS sign-in tokens (worker/src/ups_session.js; Keith 2026-11-29 "B now"): the 2.0 phone app holds a UPS-only token; MFL's
-- session id is kept here ENCRYPTED (AES-GCM, env.UPS_SESSION_KEY), keyed by the SHA-256 of the token. One row per sign-in;
-- expired rows are purged on the next sign-in; Sign out deletes the row. The worker also creates this table on first sign-in.
CREATE TABLE IF NOT EXISTS ups_sessions (
  token_hash   TEXT PRIMARY KEY,
  league_id    TEXT NOT NULL,
  franchise_id TEXT NOT NULL,
  mfl_sealed   TEXT NOT NULL,
  created_at   TEXT NOT NULL,
  expires_at   TEXT NOT NULL
);
