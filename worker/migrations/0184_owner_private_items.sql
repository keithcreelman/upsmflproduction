-- 0184_owner_private_items.sql
-- What an owner keeps on their own account: live plans, saved scenarios and their checks, watch list, column sets, settings
-- and alert choices (worker/src/owner_store.js). NOT APPLIED. Nothing reads or writes it until OWNER_STORE_TEAMS (or
-- ALERT_CHOICES_TEAMS) is set. The worker never creates it: without this migration the routes answer "unavailable".
--
-- One table, no other index: every statement is a search on the primary key, and a save writes one row.
-- owner_term separates one owner of a franchise from the next (OWNER_STORE_TERMS). body stays last, so a list of what is saved
-- never has to read it.
CREATE TABLE IF NOT EXISTS owner_private_items (
  league_id    TEXT    NOT NULL,
  franchise_id TEXT    NOT NULL,
  owner_term   INTEGER NOT NULL,
  kind         TEXT    NOT NULL,             -- plan | scenario | check | watchlist | columns | settings | alerts
  season       TEXT    NOT NULL DEFAULT '',  -- the season a plan, scenario or check is about; '' for the rest
  item_id      TEXT    NOT NULL,             -- 'main' for a kind with one item; '<scenario>.<check>' for a check
  version      INTEGER NOT NULL,             -- the server's time in ms at the last save, always rising
  name         TEXT    NOT NULL DEFAULT '',
  bytes        INTEGER NOT NULL,
  saves_day    TEXT    NOT NULL,             -- UTC day of the last save, and how many that day
  saves_today  INTEGER NOT NULL,
  created_at   TEXT    NOT NULL,
  body         TEXT    NOT NULL,             -- the owner's JSON, exactly as sent
  PRIMARY KEY (league_id, franchise_id, owner_term, kind, season, item_id)
) WITHOUT ROWID;
