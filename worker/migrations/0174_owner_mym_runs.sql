-- 0174_owner_mym_runs.sql
-- Claims for owner Mid-Year Multis applied by the worker (worker/src/owner_mym.js). Used only where OWNER_MYM_LEAGUES
-- lists the league; production lists none. The worker's submit route also creates these if missing (CREATE ... IF NOT
-- EXISTS, the same statements: MYM_RUNS_DDL); reads never create them.
--
-- One row per player per season (the primary key): one MYM per player per season, claimed before MFL is touched.
-- One MYM per team in flight, from the claim until its history row is written (the partial unique index): the
-- 4-per-season count read after a claim already holds every earlier MYM of the team's.

CREATE TABLE IF NOT EXISTS ups_owner_mym_runs (
  league_id TEXT NOT NULL, season TEXT NOT NULL, player_id TEXT NOT NULL,
  franchise_id TEXT NOT NULL, option_key TEXT NOT NULL, request_hash TEXT NOT NULL,
  terms_json TEXT NOT NULL, prior_json TEXT NOT NULL, sub_type TEXT, state TEXT NOT NULL, detail TEXT,
  attempt INTEGER NOT NULL DEFAULT 1, history_recorded INTEGER NOT NULL DEFAULT 0,
  requested_at_utc TEXT NOT NULL, sent_at_utc TEXT, settled_at_utc TEXT, updated_at_utc TEXT NOT NULL,
  PRIMARY KEY (league_id, season, player_id));

CREATE UNIQUE INDEX IF NOT EXISTS ux_owner_mym_team_in_flight ON ups_owner_mym_runs (league_id, season, franchise_id)
  WHERE state IN ('claimed', 'sending', 'unconfirmed') OR (state = 'applied' AND history_recorded = 0);

CREATE INDEX IF NOT EXISTS ix_owner_mym_team_state ON ups_owner_mym_runs (league_id, season, franchise_id, state);
