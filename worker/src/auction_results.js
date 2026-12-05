// Auction results for Reports › Auction value (Keith 2026-12-05). Read-only.
//
// Keith 2026-12-05: "Those results from July were test results ... any auction that occurred before July is the ERA and anything after July or
// during July into August is the free agent auction." MFL's transactions export still carries the 2026-07-15..17 test run as ordinary AUCTION_WON
// rows (18 of them; 11 of those players were re-won in the real FA Auction), so it can't say which July/August wins are real. The worker's own
// finalization record can: ups_auction_contract_finalizations holds one row per player the FA Auction actually turned into a contract
// (source 'faa'; 182 for 74598 in 2026, the exact count of MFL's 2026-07-26..08-04 wins and none of the test run). The app counts an MFL
// July/August win only when it is here for the same team; a win before July is the Expired Rookie Auction and is counted from MFL as is.
//
// One indexed read: idx_auction_contract_final_season_league (season, league_id, source); 183 rows read for 74598 in 2026.

const _s = (v) => String(v == null ? "" : v).trim();
const _fid = (v) => { const d = _s(v).replace(/\D/g, ""); return d ? d.padStart(4, "0") : ""; };

// -> [{ pid, fid, k }] (k = the winning bid in $K, or null when not recorded), or null when it can't be read.
export async function faaFinalized(env, { season, leagueId }) {
  const db = env && env.UPS_MFL_DB;
  if (!db) return null;
  try {
    const r = await db.prepare(
      `SELECT player_id AS pid, winner_fid AS fid, won_bid_k AS k FROM ups_auction_contract_finalizations
        WHERE season = ? AND league_id = ? AND source = 'faa'`
    ).bind(String(season), String(leagueId)).all();
    if (!r || !Array.isArray(r.results)) return null;
    const out = [];
    for (const row of r.results) {
      const pid = _s(row && row.pid), fid = _fid(row && row.fid), k = Number(row && row.k);
      if (!pid || !fid) return null;   // a row without a player or a winner makes the whole answer unreadable
      out.push({ pid, fid, k: Number.isFinite(k) && k > 0 ? k : null });
    }
    return out;
  } catch (_) { return null; }
}
