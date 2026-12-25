-- 0185 · Live auction and rookie draft rooms (worker/src/live_rooms/). NOT APPLIED anywhere: the rooms are switched off (LIVE_ROOMS is empty).
-- MFL holds the auction and the draft. These tables are a copy of its public record, plus what happened to each request an owner made.
-- Every read is one row by primary key or a short range of one index, and every table is WITHOUT ROWID, so a write is one row plus the one index named below.
-- NO TABLE HERE HAS A COLUMN FOR A BID AMOUNT AN OWNER TYPED, A PRIVATE MAXIMUM OR A BID MESSAGE. Do not add one.

-- The board: one row per event and season. Written only when what MFL shows has changed.
CREATE TABLE IF NOT EXISTS room_board (
  league_id  TEXT NOT NULL,
  season     TEXT NOT NULL,
  event      TEXT NOT NULL CHECK (event IN ('faa','era','draft')),
  version    INTEGER NOT NULL,
  changed_at INTEGER NOT NULL,           -- milliseconds
  body       TEXT NOT NULL,              -- JSON (board.js)
  PRIMARY KEY (league_id, season, event)
) WITHOUT ROWID;

-- When MFL was last read for an event, and by whom it may be read next. Small, so a screen asking "anything new?" reads one short row.
CREATE TABLE IF NOT EXISTS room_reader (
  league_id   TEXT NOT NULL,
  season      TEXT NOT NULL,
  event       TEXT NOT NULL CHECK (event IN ('faa','era','draft')),
  version     INTEGER NOT NULL DEFAULT 0,
  digest      TEXT,                      -- of the list behind this version
  claimed_at  INTEGER NOT NULL DEFAULT 0,
  read_at     INTEGER,                   -- the last good read that agreed with the board
  teams_at    INTEGER,                   -- rosters and money last read
  doubt       TEXT,                      -- a shorter list MFL has shown since; the board waits until MFL keeps showing it
  doubt_since INTEGER,
  doubt_count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (league_id, season, event)
) WITHOUT ROWID;

-- Each record MFL has shown, once. first_seen_at against the record's own time is how far behind the board was.
CREATE TABLE IF NOT EXISTS room_events (
  league_id     TEXT NOT NULL,
  season        TEXT NOT NULL,
  event         TEXT NOT NULL,
  record        TEXT NOT NULL,           -- MFL's own public record
  first_seen_at INTEGER NOT NULL,
  gone_at       INTEGER,                 -- MFL stopped showing it
  PRIMARY KEY (league_id, season, event, record)
) WITHOUT ROWID;

-- Records an owner's request saw before the shared board did, so the next request can tell a list that is behind. Never shown to anyone: the board must not move because
-- somebody pressed. Read by a short range of its key: since the board was last read, and at least five minutes.
CREATE TABLE IF NOT EXISTS room_seen (
  league_id TEXT NOT NULL,
  season    TEXT NOT NULL,
  event     TEXT NOT NULL,
  seen_at   INTEGER NOT NULL,
  record    TEXT NOT NULL,               -- MFL's own public record
  PRIMARY KEY (league_id, season, event, seen_at, record)
) WITHOUT ROWID;

-- What happened to each request. The team that signed in is part of the key, so nobody can read or reuse another team's.
CREATE TABLE IF NOT EXISTS room_requests (
  league_id    TEXT NOT NULL,
  season       TEXT NOT NULL,
  by_team      TEXT NOT NULL,            -- whose sign-in made it
  id           TEXT NOT NULL,
  event        TEXT NOT NULL,
  kind         TEXT NOT NULL CHECK (kind IN ('bid','nominate','pick')),
  team         TEXT NOT NULL,            -- whose bid or pick it is (the commissioner may enter another team's pick)
  target       TEXT NOT NULL,            -- the player; for a pick, its number (1.04)
  player_id    TEXT NOT NULL,
  step         TEXT NOT NULL CHECK (step IN ('checking','sending','confirmed','refused','not_confirmed','not_made','on_mfl')),
  code         TEXT,                     -- why, as a code. Never text from MFL and never an amount
  raised       INTEGER NOT NULL DEFAULT 0, -- 1: a raise of a maximum the team already held, which MFL's public list can't show
  before_key   TEXT,                     -- the last public record MFL had on this player when it was sent
  hold         TEXT,                     -- what this request locks while it isn't settled
  made_at      INTEGER NOT NULL,
  sent_at      INTEGER,
  done_at      INTEGER,
  clear_reads  INTEGER NOT NULL DEFAULT 0, -- checks that found MFL's list whole and this not on it
  clear_at     INTEGER,
  PRIMARY KEY (league_id, season, by_team, id)
) WITHOUT ROWID;
CREATE UNIQUE INDEX IF NOT EXISTS room_requests_hold ON room_requests (league_id, season, event, hold) WHERE hold IS NOT NULL;

-- The commissioner's switch. No row, or a row that can't be read, means actions are off.
CREATE TABLE IF NOT EXISTS room_switch (
  league_id  TEXT NOT NULL PRIMARY KEY,
  actions    INTEGER NOT NULL DEFAULT 0 CHECK (actions IN (0,1)),
  blocked    TEXT NOT NULL DEFAULT '[]', -- players nobody may bid on (retired and released while the auction runs)
  changed_at INTEGER NOT NULL,
  changed_by TEXT NOT NULL
) WITHOUT ROWID;
