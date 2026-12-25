// whole_read.js — is MFL's answer the whole list? For the route that clears a contract because of who is NOT on a list.
//
// A list can come back short and still look like an answer. So before anybody's absence is acted on, it is held against something else:
//   • MFL's own status of each player (statusOf), which names his team or says he is a free agent;
//   • our last two saved copies of the rosters (lastRosterCopies): whoever was on a team then and isn't now has to have left in MFL's log (leftWithout).
// Each answers null when it can't tell, and the caller writes nothing.
const s = (v) => String(v == null ? "" : v).trim(), digits = (v) => s(v).replace(/\D/g, ""), team = (v) => (digits(v) ? digits(v).padStart(4, "0").slice(-4) : "");
const list = (v) => [].concat(v == null ? [] : v).filter(Boolean);

/** MFL's playerRosterStatus: player id → his teams ([] = a free agent). Null unless it answers for every one of `pids`. */
export function statusOf(data, pids) {
  if (!data || data.error || !data.playerRosterStatuses || typeof data.playerRosterStatuses !== "object") return null;
  const out = new Map();
  for (const p of list(data.playerRosterStatuses.playerStatus)) {
    const teams = list(p.roster_franchise).map((r) => team(r.franchise_id)), free = s(p.is_fa) !== "" && s(p.is_fa) !== "0";
    if (!digits(p.id) || teams.some((t) => !t) || (!teams.length && !free)) return null;
    out.set(digits(p.id), teams);
  }
  return pids.every((id) => out.has(id)) ? out : null;
}

/**
 * The same answer, player by player: id → his teams, [] when it says he is a free agent, or null when it says neither (or leaves him out). MFL can
 * leave the team out of every entry when a week has no lineups. Null when it isn't an answer at all.
 */
export function eachStatusOf(data, pids) {
  if (!data || data.error || !data.playerRosterStatuses || typeof data.playerRosterStatuses !== "object") return null;
  const by = new Map(list(data.playerRosterStatuses.playerStatus).map((p) => [digits(p.id), p])), out = new Map();
  for (const id of pids) {
    const one = by.get(id), said = one ? statusOf({ playerRosterStatuses: { playerStatus: one } }, [id]) : null;
    out.set(id, said ? said.get(id) : null);
  }
  return out;
}

/** Everyone on a roster in this answer, player id → his team, or null when a team of the league isn't in it or has nobody. */
function rostered(data, teams) {
  const byTeam = new Map(list(data && !data.error && data.rosters && data.rosters.franchise).map((f) => [team(f.id), list(f.player).map((p) => digits(p.id)).filter(Boolean)]));
  return teams.every((t) => (byTeam.get(t) || []).length) ? new Map([...byTeam].flatMap(([t, ids]) => ids.map((id) => [id, t]))) : null;
}

const HOUR = 3600000, HOURLY_BACK = 24, DAILY_BACK = 7;
/**
 * The last two saved copies of this league's rosters that have every team in them, newest first: { used: [{ key, at, teams, players: Map(id → team) }],
 * notUsed: [{ copy, why }] }. The hourly ones first (index.js, snapshotRostersHourlyToR2), then the daily ones. Fewer than two when there aren't two.
 */
export async function lastRosterCopies(bucket, { leagueId, season, teams, now }) {
  const used = [], notUsed = [];
  if (!bucket || !teams.length) return { used, notUsed };
  const read = async (key) => { const o = await bucket.get(key); return o ? { data: JSON.parse(await o.text()), about: o.customMetadata || {} } : null; };
  const skip = (copy, why) => { notUsed.push({ copy, why }); };
  const take = (key, data, lg, yr, taken, days) => {
    const at = Date.parse(s(taken));
    if (s(lg) !== s(leagueId) || s(yr) !== s(season)) return skip(key, "another league or season");
    if (!(at <= now)) return skip(key, "it doesn't say when it was taken");
    if (now - at > days * 24 * HOUR) return skip(key, "too old");
    const players = rostered(data, teams);
    if (!players) return skip(key, "a team is missing or has no players");
    if (!used.some((c) => c.at === Math.floor(at / 1000))) used.push({ key, at: Math.floor(at / 1000), teams: teams.length, players });
  };
  for (let h = 0; h <= HOURLY_BACK && used.length < 2; h += 1) {
    const d = new Date(now - h * HOUR).toISOString(), key = `snapshots/hourly/${d.slice(0, 10)}/${d.slice(11, 13)}.json`;
    try { const c = await read(key); if (c) take(key, c.data, c.about.mfl_league_id, c.about.season, c.about.taken_at_utc, 2); else skip(key, "no copy"); } catch (_) { skip(key, "couldn't be read"); }
  }
  for (let i = 0; i <= DAILY_BACK && used.length < 2; i += 1) {
    const at = `snapshots/${new Date(now - i * 24 * HOUR).toISOString().slice(0, 10)}`, key = `${at}/rosters.json`;
    try {
      const about = await read(`${at}/_snapshot_meta.json`), kept = about && list(about.data.parts).some((p) => p.name === "rosters" && p.ok) ? await read(key) : null;
      if (kept) take(key, kept.data, about.data.league_id, about.data.season_year, about.data.iso_timestamp, DAILY_BACK + 1); else skip(key, "no copy");
    } catch (_) { skip(key, "couldn't be read"); }
  }
  return { used: used.sort((x, y) => y.at - x.at), notUsed };
}

// Who a transaction put on a team and who it took off, by type. A type whose shape isn't known here explains nothing.
const FIELDS = { FREE_AGENT: [0, 1], LOAD_ROSTERS: [0, 1], BBID_WAIVER: [0, 2], AUCTION_WON: [0, null] };
const MARGIN_S = 900;   // MFL's answer behind a copy can be a few minutes older than the copy
/** Those of `gone` whose last move in MFL's log since `since` didn't take them off a team. Null when the log can't be read. */
export function leftWithout(data, gone, since) {
  if (!data || data.error || !data.transactions || typeof data.transactions !== "object") return null;
  const off = new Map(), ids = (v) => s(v).split(",").map(digits).filter(Boolean);
  for (const t of list(data.transactions.transaction).sort((a, b) => Number(a.timestamp) - Number(b.timestamp))) {
    const f = FIELDS[s(t.type).toUpperCase()], parts = s(t.transaction).split("|");
    if (!f || !(Number(t.timestamp) >= since - MARGIN_S)) continue;
    for (const id of ids(parts[f[0]])) off.set(id, false);
    if (f[1] != null) for (const id of ids(parts[f[1]])) off.set(id, true);
  }
  return gone.filter((id) => off.get(id) !== true);
}
