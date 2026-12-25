// The contract each player had when the season ended: what a team may do about a player it has released goes by that, and not by his contract on the day of the cut.
//
// It comes from the worker's own daily copy of MFL's rosters (snapshotMflToR2 in index.js): the first one after the season's last game, before anything can be extended,
// tagged, restructured or cut. MFL shows only today's contracts, and lowers every player's years when the new league year starts. No table holds this moment: src_contracts
// is loaded by hand, on no fixed day, and ups_drop_events holds the contract just before the cut. Reading the copy costs no database rows.
import { HOUR, easternTime } from "./rules.js";

/** The Tuesday after Week 17, the season's last: seventeen weeks and a day after Labor Day. "2026" → "2027-01-05". */
export function firstMorningAfter(season) {
  const first = new Date(Date.UTC(Number(season), 8, 1)), laborDay = 1 + ((8 - first.getUTCDay()) % 7);
  return new Date(Date.UTC(Number(season), 8, laborDay + 120)).toISOString().slice(0, 10);
}
/** From this moment a cut is one made in the offseason. */
export const seasonOver = (season) => easternTime(firstMorningAfter(season));

const TRIES = 7, WAIT = 8000, list = (v) => (Array.isArray(v) ? v : v ? [v] : []);
/**
 * → Map of player → {status, years: years left, that season included, or null}, or null when there is no whole copy to go by. A later morning's copy can only be missing
 * players who have been cut since, and a missing player is never let through for it.
 */
export async function contractsAtSeasonsEnd(d, league, season) {
  const name = `entering|${league}|${season}`, kept = d.memo.get(name); if (kept) return kept;
  const bucket = d.env.UPS_MFL_BACKUPS; if (!bucket) return null;
  let timer; const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error("late")), d.mflWaitMs || WAIT); });
  try {
    for (let i = 0; i < TRIES; i++) {
      const day = new Date(Date.parse(`${firstMorningAfter(season)}T00:00:00Z`) + i * 24 * HOUR).toISOString().slice(0, 10);
      const copy = await Promise.race([bucket.get(`snapshots/${day}/rosters.json`), late]); if (!copy) continue;
      const of = copy.customMetadata || {}; if (String(of.season) !== season || String(of.mfl_league_id) !== league) return null;
      const teams = list(JSON.parse(await Promise.race([copy.text(), late])).rosters?.franchise), out = new Map();
      if (new Set(teams.map((f) => f.id)).size !== 12 || teams.some((f) => !list(f.player).length)) return null;
      for (const f of teams) for (const p of list(f.player)) { const years = String(p.contractYear ?? "").trim(); out.set(String(p.id), { status: String(p.contractStatus || "").trim(), years: /^\d+$/.test(years) ? Number(years) : null }); }
      d.memo.set(name, out); return out;
    }
    return null;
  } catch { return null; } finally { clearTimeout(timer); }
}
