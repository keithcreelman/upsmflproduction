-- Stored position season totals for 2.0's season-stat ranks (#1515; Keith 2026-12-07 "B").
-- Written only by pipelines/etl/scripts/build_position_season_stats.mjs after the nflverse stats refresh; read by
-- GET /api/position-season-stats. Per (season, through_week): one '_meta' row, and each position group's JSON in
-- parts (a D1 statement is limited to 100 kB, so a group is split).
CREATE TABLE IF NOT EXISTS nfl_position_season_stats (
  season       INTEGER NOT NULL,
  through_week INTEGER NOT NULL,
  pos_group    TEXT    NOT NULL,
  part         INTEGER NOT NULL,
  payload      TEXT    NOT NULL,
  PRIMARY KEY (season, through_week, pos_group, part)
) WITHOUT ROWID;
