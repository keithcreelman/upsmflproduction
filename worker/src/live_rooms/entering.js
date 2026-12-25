// The contract each player had when the season ended: what a team may do about a player it has released goes by that, and not by his contract on the day of the cut.
//
// The season ends with the kickoff of its last game, from MFL's own end week and schedule. The contracts come from the worker's own daily copy of MFL's rosters
// (snapshotMflToR2 in index.js), the first morning after that game and no other. MFL shows only today's contracts, and lowers every player's years when the new league
// year starts. No table holds this moment: src_contracts is loaded by hand, on no fixed day, and ups_drop_events holds the contract just before the cut.
//
// A copy says what a player had when it was made. So it answers for a player only if nothing happened to him between the last game and that minute: not in MFL's own log
// of the season, and not in the league's own records of contract changes. Anything missing or unreadable here is "nothing on record", which is never a yes.
import { HOUR } from "./rules.js";
import { reader } from "./board.js";

const WAIT = 8000, MORNING = 9 * HOUR, DAY = 24 * HOUR, list = (v) => (Array.isArray(v) ? v : v ? [v] : []), day = (ms) => new Date(ms).toISOString().slice(0, 10);
/** The morning after a game is the first 09:00 UTC after it, when the daily copy is made. */
const morningAfter = (at) => day(at + DAY - MORNING);
/** The Tuesday that closes an NFL week: week 1 ends the Tuesday eight days after Labor Day. ("2026", 17) → "2027-01-05". */
export function weekCloses(season, week) {
  const first = new Date(Date.UTC(Number(season), 8, 1)), laborDay = 1 + ((8 - first.getUTCDay()) % 7);
  return day(Date.UTC(Number(season), 8, laborDay + 7 * week + 1));
}
/**
 * When the season ended: the kickoff of the last game of MFL's end week. → ms, or null when MFL doesn't say, or that week isn't over as it was planned: every NFL team
 * once, every game finished with a score, and the last one inside its own week.
 */
export async function seasonsEnd(d, season) {
  const name = `ended|${season}`, kept = d.memo.get(name); if (kept) return kept;
  try {
    const read = reader(d, season), week = String((await read("league")).league.endWeek || ""); if (!/^[1-9]\d?$/.test(week)) return null;
    const plan = (await read("nflSchedule", { W: week })).nflSchedule; if (String(plan.week) !== week) return null;
    const games = list(plan.matchup), teams = games.flatMap((g) => list(g.team)); if (teams.length !== 32 || new Set(teams.map((x) => x.id)).size !== 32) return null;
    if (games.some((g) => !/^\d{9,11}$/.test(String(g.kickoff)) || String(g.gameSecondsRemaining) !== "0") || teams.some((x) => !/^\d+$/.test(String(x.score ?? "")))) return null;
    const end = Math.max(...games.map((g) => Number(g.kickoff))) * 1000, first = morningAfter(end);
    if (first > weekCloses(season, Number(week)) || first <= weekCloses(season, Number(week) - 1)) return null;
    d.memo.set(name, end); return end;
  } catch { return null; }
}

/** MFL's log lines that are about no player at all. */
const NOBODYS = ["LOCK_ALL_PLAYERS", "UNLOCK_ALL_PLAYERS", "BBID_AUTO_PROCESS_WAIVERS"];
/** Everyone named in MFL's log between two moments, whatever for. → Set, or null when the log can't be read or doesn't reach back that far. */
function namedBetween(answer, from, to) {
  const rows = list(answer && answer.transactions && answer.transactions.transaction), out = new Set(); let reaches = false;
  for (const { type, timestamp, franchise, franchise2, expires, ...said } of rows) {
    if (!/^\d{9,11}$/.test(String(timestamp))) return null;
    const at = Number(timestamp) * 1000; if (at < from) reaches = true;
    if (at < from || at > to || NOBODYS.includes(type)) continue;
    const words = Object.values(said).flatMap((v) => String(v).split(/[^0-9A-Za-z_]+/)).filter(Boolean); if (!words.length) return null;
    for (const x of words) out.add(x);
  }
  return reaches ? out : null;
}
/** The one copy, with the minute it was made and everyone who moved before that. → {at, players, moved}, or null. */
async function theCopy(d, league, season, end) {
  const name = `entering|${league}|${season}`, kept = d.memo.get(name); if (kept) return kept;
  const bucket = d.env.UPS_MFL_BACKUPS; if (!bucket) return null;
  let timer; const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error("late")), d.mflWaitMs || WAIT); });
  try {
    const copy = await Promise.race([bucket.get(`snapshots/${morningAfter(end)}/rosters.json`), late]), of = copy.customMetadata || {}, at = copy.uploaded ? new Date(copy.uploaded).getTime() : NaN;
    if (String(of.season) !== season || String(of.mfl_league_id) !== league || !(at > end)) return null;
    const teams = list(JSON.parse(await Promise.race([copy.text(), late])).rosters?.franchise), players = new Map();
    if (new Set(teams.map((f) => f.id)).size !== 12 || teams.some((f) => !list(f.player).length)) return null;
    for (const f of teams) for (const p of list(f.player)) { const years = String(p.contractYear ?? "").trim(); players.set(String(p.id), { team: String(f.id), status: String(p.contractStatus || "").trim(), years: /^\d+$/.test(years) ? Number(years) : null }); }
    const moved = namedBetween(await reader(d, season)("transactions"), end, at); if (!moved) return null;
    const out = { at, players, moved }; d.memo.set(name, out); return out;
  } catch { return null; } finally { clearTimeout(timer); }
}

/** The league's own records of contract changes, by player and season. A change begun and not known to be finished has no end. Five to a statement is D1's limit. */
const CHANGES = ["ups_extension_submissions", "ups_mym_submissions", "ups_restructure_submissions", "ups_tag_submissions"].map((t) => `SELECT submitted_at_utc AS at, submitted_at_utc AS until FROM ${t} WHERE season IN (?1,?2) AND league_id=?3 AND player_id=?4`)
  .concat("SELECT finalized_at_unix, finalized_at_unix FROM ups_auction_contract_finalizations WHERE player_id=?4 AND season IN (?1,?2) AND league_id=?3").join(" UNION ALL ");
const OWNERS_OWN = ["ups_owner_extension_runs", "ups_owner_mym_runs"].map((t) => `SELECT requested_at_utc AS at, COALESCE(settled_at_utc,'open') AS until FROM ${t} WHERE league_id=?3 AND season IN (?1,?2) AND player_id=?4`);
/** A stored time, in any of the ways the tables write one. All are UTC. → ms, or NaN. */
const stored = (v) => (typeof v === "number" ? v * 1000 : /^\d{4}-\d\d-\d\d[ T]\d\d:\d\d(:\d\d(\.\d+)?)?Z?$/.test(String(v)) ? Date.parse(`${String(v).replace(" ", "T").replace("Z", "")}Z`) : NaN);
/** Whether his contract was changed, or may have been, between two moments. Throws when the records can't be read. */
async function changedBetween(d, league, seasons, player, from, to) {
  const ask = async (sql) => (await d.env.UPS_MFL_DB.prepare(sql).bind(...seasons, league, player).all()).results;
  const own = OWNERS_OWN.map((sql) => ask(sql).catch((e) => { if (/no such table/i.test(String(e && e.message))) return []; throw e; }));   // made with the first one an owner sends
  return (await Promise.all([ask(CHANGES), ...own])).flat().some((r) => !(stored(r.at) > to) && !(stored(r.until) < from));
}

/** What a player had when the season ended. → {at: when the copy was made, had: {team, status, years: years left, that season included, or null} or null when nobody had him}, or null: nothing to go by. */
export async function contractAtSeasonsEnd(d, league, season, player, end) {
  const copy = end === null ? null : await theCopy(d, league, season, end); if (!copy || copy.moved.has(player)) return null;
  try { return (await changedBetween(d, league, [season, String(Number(season) + 1)], player, end, copy.at)) ? null : { at: copy.at, had: copy.players.get(player) || null }; } catch { return null; }
}
