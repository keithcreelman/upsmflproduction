// player_seasons.js -- one player's finished seasons for the player card (GET /api/player-seasons).
//
// WHY THIS TABLE: src_pointssummary holds a season's full total (UPS Weeks 1-16 through 2020, 1-17 from 2021). The weekly table
// behind /api/player-bundle's career_summary is missing playoff weeks (#1307): on a 50-player sample, 2011-2025, its season totals
// matched MFL in 159 of 334 player-seasons and this table matched in 333 (checked 2026-12-07).
//
// COST (production D1, 2026-12-07): 13 rows read for a 12-season player (idx_pointssummary_player) + 1 for the latest loaded season
// (primary key). No MFL reads. No ORDER BY in SQL: the rows are sorted here.
//
// src_pointssummary is loaded by hand (scripts/load_local_to_d1.py), so a finished season can be missing for a while. loadedThrough
// lets the screen say so instead of leaving a year out of a career total.
import { applyRankPending } from "./rank_pending.js";

export const PLAYER_SEASONS_SQL =
  "SELECT season, positional_grouping AS pos_group, games_played, points_total, pos_rank, pos_ppg_rank " +
  "FROM src_pointssummary WHERE player_id = ?";
export const LOADED_THROUGH_SQL = "SELECT MAX(season) AS season FROM src_pointssummary";

// "mfl_id" as asked -> the plain id, or null (digits only; nothing is stripped out of a bad value)
export function playerSeasonsId(raw) {
  const s = String(raw == null ? "" : raw).trim();
  return /^\d{1,7}$/.test(s) && Number(s) > 0 ? Number(s) : null;
}

// -> { ok, mfl_id, loaded_through, seasons: [newest first] }. Values come back as stored: an absent figure is null, never 0.
export async function readPlayerSeasons(db, pid) {
  const [mine, latest] = await Promise.all([
    db.prepare(PLAYER_SEASONS_SQL).bind(pid).all(),
    db.prepare(LOADED_THROUGH_SQL).first(),
  ]);
  const through = latest && latest.season != null ? Number(latest.season) : null;
  const seasons = ((mine && mine.results) || [])
    .map((r) => applyRankPending(String(pid), r))
    .sort((a, b) => Number(b.season) - Number(a.season));
  return { ok: true, mfl_id: String(pid), loaded_through: through, seasons };
}
