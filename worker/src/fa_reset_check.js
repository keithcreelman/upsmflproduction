// fa_reset_check.js — the look before /admin/reset-fa-contracts blanks the contracts of players no team has. It writes nothing.
//
// The look says which two saved copies of the rosters it used, how many teams and players MFL shows, who left with no explanation, exactly who would be
// reset, and exactly who wouldn't be and why. When nothing speaks against the run it also gives a receipt. The run needs that receipt, and does the whole
// look again: it writes only if the receipt is recent and everything on the list is as it was. The receipt is signed, so it can't be made by hand, and it
// holds no names, only fingerprints.
import { eachStatusOf, lastRosterCopies, leftWithout } from "./whole_read.js";

const s = (v) => String(v == null ? "" : v).trim(), digits = (v) => s(v).replace(/\D/g, ""), team = (v) => (digits(v) ? digits(v).padStart(4, "0").slice(-4) : "");
const list = (v) => [].concat(v == null ? [] : v).filter(Boolean), plural = (n) => `${n} player${n === 1 ? "" : "s"}`;
export const CHECK_GOOD_FOR_MS = 30 * 60 * 1000;
const contractOf = (p) => ({ salary: s(p && p.salary), contractStatus: s(p && p.contractStatus), contractYear: s(p && p.contractYear), contractInfo: s(p && p.contractInfo) });
const nothing = (c) => c.contractStatus === "" && c.contractInfo === "" && ["", "0"].includes(c.salary) && ["", "0"].includes(c.contractYear);
const SPOT = { TAXI_SQUAD: ", taxi squad", INJURED_RESERVE: ", injured reserve" };

/**
 * read(type, params) → { ok, data } from MFL. contractRows(data) → MFL's contract rows, or null.
 * → { refuse, report, reset: [player ids], contracts: { id: MFL's row }, parts }. refuse: null, or { error, message, … } and nothing may be written.
 */
export async function lookAtReset({ read, contractRows, bucket, leagueId, season, now }) {
  const report = { season, league_id: leagueId, checked_at_utc: new Date(now).toISOString(), copies: [], copies_not_used: [], teams: 0, rostered_count: 0, contract_rows: 0, unexplained_departures: [], explained_departures: 0, would_reset: [], would_not_reset: [] };
  const stop = (error, message, more = {}) => ({ refuse: { error, message: `${message} Nothing was written.`, ...more }, report, reset: [], contracts: {}, parts: null });

  const rosters = await read("rosters");
  if (!rosters.ok) return stop("Failed to fetch rosters from MFL", "Couldn't read the rosters on MFL.");
  const onTeam = new Map(), withPlayers = new Set();
  for (const f of list(rosters.data && rosters.data.rosters && rosters.data.rosters.franchise)) for (const p of list(f.player)) if (digits(p.id)) { onTeam.set(digits(p.id), { team: team(f.id), status: s(p.status) }); withPlayers.add(team(f.id)); }
  // Everyone not on these rosters is reset, so they have to be whole: every team in the league, each with players.
  const league = await read("league"), teams = list(league.ok && league.data && league.data.league && league.data.league.franchises && league.data.league.franchises.franchise).map((f) => team(f.id)).filter((id) => id && id !== "0000");
  if (!teams.length) return stop("league_unreadable", "Couldn't read the league's teams on MFL.");
  Object.assign(report, { teams: teams.length, rostered_count: onTeam.size });
  const without = teams.filter((id) => !withPlayers.has(id));
  if (without.length) return stop("rosters_unreadable", "MFL's rosters came back incomplete.", { franchises_without_players: without });

  const salaries = await read("salaries");
  if (!salaries.ok) return stop("Failed to fetch salaries from MFL", "Couldn't read the contracts on MFL.");
  const rows = contractRows(salaries.data);
  if (!rows) return stop("salaries_unreadable", "Couldn't read the contracts on MFL.");
  const contracts = Object.fromEntries(rows.map((p) => [digits(p && p.id), p]).filter(([id]) => id && id !== "0000")), ids = Object.keys(contracts).sort();
  report.contract_rows = ids.length;
  const reset = ids.filter((id) => !onTeam.has(id) && !nothing(contractOf(contracts[id])));

  // MFL's own word on each of them: a team's list can be a player or two short and still have everybody else.
  // One player from each team is asked about too: MFL can leave teams out of this answer, and that has to show here rather than look like free agency.
  const known = [...new Map([...onTeam].map(([id, on]) => [on.team, id])).values()], asked = [...reset, ...known], said = new Map();
  let answers = 0, asks = 0;
  for (let i = 0; i < asked.length; i += 100) {
    const some = asked.slice(i, i + 100), answer = await read("playerRosterStatus", { P: some.join(",") }), status = answer.ok ? eachStatusOf(answer.data, some) : null;
    asks += 1; if (status) answers += 1;
    for (const id of some) said.set(id, status ? status.get(id) : null);
  }
  const still = new Map(reset.filter((id) => said.get(id) && said.get(id).length).map((id) => [id, said.get(id)])), unsaid = new Set(reset.filter((id) => !said.get(id)));
  const calledFree = known.filter((id) => said.get(id) && !said.get(id).length), teamNamed = known.filter((id) => said.get(id) && said.get(id).length).length;
  report.status_check = {
    to_reset: { asked: reset.length, free_agent: reset.length - still.size - unsaid.size, on_a_team: still.size, not_said: unsaid.size },
    known_on_a_team: { asked: known.length, team_named: teamNamed, called_free_agent: calledFree.length, not_said: known.length - teamNamed - calledFree.length },
    says: answers < asks ? `MFL's player status couldn't be read (${answers} of ${asks} answers).`
      : teamNamed === known.length ? `MFL's player status names a team for all ${known.length} players we asked about who are on one.`
        : `MFL's player status names a team for only ${teamNamed} of ${known.length} players who are on one, so right now it can't show that a player missing from the rosters is still on a team. The run stops for any player it says nothing about.`,
  };
  // And our last two saved copies: whoever was on a team then and isn't now has to have left in MFL's log. Two, because the last one could be short of the same player.
  let unexplained = [], copies = { used: [], notUsed: [] };
  if (reset.length) {
    copies = await lastRosterCopies(bucket, { leagueId, season, teams, now });
    Object.assign(report, { copies: copies.used.map((c) => ({ copy: c.key, taken_at_utc: new Date(c.at * 1000).toISOString(), minutes_old: Math.round((now / 1000 - c.at) / 60), teams: c.teams, players: c.players.size })), copies_not_used: copies.notUsed });
  }
  const gone = copies.used.map((c) => [...c.players.keys()].filter((id) => !onTeam.has(id))), left = [...new Set(gone.flat())];
  let log = null;
  if (left.length) {
    const answer = await read("transactions");
    log = answer.ok ? copies.used.map((c, i) => leftWithout(answer.data, gone[i], c.at)) : null;
    if (log && log.every(Boolean)) unexplained = [...new Set(log.flat())].sort(); else log = null;
  }

  const names = await namesOf(read, [...new Set([...ids, ...onTeam.keys(), ...left])]);
  const say = (id, more) => ({ player_id: id, name: names.get(id) || "", ...more }), contract = (id) => ({ contract: contractOf(contracts[id]) });
  if (!names.size) report.names = "MFL's player names couldn't be read, so players are shown by number.";
  report.would_reset = reset.filter((id) => !still.has(id) && !unsaid.has(id)).map((id) => say(id, contract(id)));
  report.would_not_reset = [
    ...[...still].map(([id, on]) => say(id, { reason: `Missing from MFL's rosters, but MFL's player status has him on ${on.join(" and ")}. This stops the run.` })),
    ...[...unsaid].map((id) => say(id, { reason: "MFL's player status says neither that he is on a team nor that he is a free agent. This stops the run." })),
    ...[...onTeam].sort((a, b) => a[1].team.localeCompare(b[1].team) || a[0].localeCompare(b[0])).map(([id, on]) => say(id, { reason: `On team ${on.team}${SPOT[on.status] || ""}.` })),
    ...ids.filter((id) => !onTeam.has(id) && nothing(contractOf(contracts[id]))).map((id) => say(id, { reason: "On no team, and MFL already shows no contract." })),
  ];
  report.unexplained_departures = unexplained.map((id) => { const c = copies.used.find((x) => x.players.has(id)); return say(id, { was_on: c.players.get(id), last_seen_in: c.key }); });
  report.explained_departures = left.length - unexplained.length;

  const counts = { rostered_now: onTeam.size, ...(copies.used[0] ? { rostered_in_copy: copies.used[0].players.size, copy_at_utc: new Date(copies.used[0].at * 1000).toISOString() } : {}) };
  const refuse = still.size ? { error: "rosters_incomplete", message: `MFL's rosters are missing ${plural(still.size)} who ${still.size === 1 ? "is" : "are"} still on a team there. Nothing was written.`, still_on_a_team: still.size, player_ids: [...still.keys()].slice(0, 50) }
    : unsaid.size ? { error: "roster_status_unreadable", message: `Couldn't check on MFL that each of these players is a free agent: its player status ${answers < asks ? "couldn't be read" : `says nothing either way for ${unsaid.size} of ${reset.length}`}. Nothing was written.`, to_clear: reset.length, player_ids: [...unsaid].slice(0, 50) }
    : reset.length && calledFree.length ? { error: "roster_status_unreadable", message: `Couldn't check on MFL that each of these players is a free agent: its player status also calls ${plural(calledFree.length)} on its own rosters ${calledFree.length === 1 ? "a free agent" : "free agents"}. Nothing was written.`, player_ids: calledFree }
    : reset.length && copies.used.length < 2 ? { error: "roster_copy_unreadable", message: `Couldn't read two recent saved copies of the rosters to compare with${copies.used.length ? " (only one)" : ""}. Nothing was written.` }
      : left.length && !log ? { error: "transactions_unreadable", message: `${plural(left.length)} left the rosters since our saved copies, and MFL's log couldn't be read to see why. Nothing was written.`, ...counts }
        : unexplained.length ? { error: "rosters_incomplete", message: `${plural(unexplained.length)} in our last saved copies of the rosters ${unexplained.length === 1 ? "isn't" : "aren't"} on them now, and MFL's log doesn't show why. Nothing was written.`, ...counts, not_explained: unexplained.length, player_ids: unexplained.slice(0, 50) } : null;
  const parts = {
    rosters: await print([...onTeam].map(([id, on]) => `${on.team}|${id}|${on.status}`).sort()), who_would_be_reset: await print(reset.map((id) => [id, contractOf(contracts[id])])),
    who_would_not: await print(report.would_not_reset.map((x) => `${x.player_id}|${x.reason}`)), saved_copies: await print(copies.used.map((c) => [c.key, c.at, [...c.players].sort()])), departures: await print(left.sort()),
  };
  return { refuse, report, reset, contracts, parts };
}

async function namesOf(read, ids) {
  const out = new Map();
  for (let i = 0; i < ids.length; i += 200) {
    const answer = await Promise.resolve().then(() => read("players", { PLAYERS: ids.slice(i, i + 200).join(","), DETAILS: "0" })).catch(() => null);
    for (const p of list(answer && answer.ok && answer.data && answer.data.players && answer.data.players.player)) if (digits(p.id)) out.set(digits(p.id), s(p.name));
  }
  return out;
}

const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join(""), utf8 = (v) => new TextEncoder().encode(v);
const print = async (what) => hex(await crypto.subtle.digest("SHA-256", utf8(JSON.stringify(what)))).slice(0, 32);
const sign = async (secret, text) => hex(await crypto.subtle.sign("HMAC", await crypto.subtle.importKey("raw", utf8(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]), utf8(`fa-reset|${text}`)));

/** The receipt of a look that found nothing against the run. */
export async function receiptFor(secret, { leagueId, season, parts, now }) {
  const text = [leagueId, season, now, ...Object.values(parts)].join(".");
  return `${text}.${await sign(secret, text)}`;
}
const NAMES = ["rosters", "who_would_be_reset", "who_would_not", "saved_copies", "departures"];
/** → { ok, at } or { ok: false, error, message }. Only the receipt itself: whether it is ours, for this league and season, and recent. */
export async function readReceipt(secret, receipt, { leagueId, season, now }) {
  const no = (error, message) => ({ ok: false, error, message: `${message} Nothing was written.` });
  if (!s(receipt)) return no("check_first", "Run the check first (the same request without dry_run:false), read it, and send the receipt it gives you as \"check\".");
  const got = s(receipt).split("."), signature = got.pop(), [lg, yr, at, ...prints] = got;
  if (!secret || prints.length !== NAMES.length || (await sign(secret, got.join("."))) !== signature) return no("check_not_valid", "That isn't a receipt this check gave. Run the check again.");
  if (lg !== s(leagueId) || yr !== s(season)) return no("check_not_valid", "That receipt is for another league or season. Run the check again.");
  if (!(now - Number(at) >= 0 && now - Number(at) <= CHECK_GOOD_FOR_MS)) return no("check_too_old", `That check is more than ${CHECK_GOOD_FOR_MS / 60000} minutes old. Run it again and read it again.`);
  return { ok: true, at: Number(at), parts: Object.fromEntries(NAMES.map((n, i) => [n, prints[i]])) };
}
/** What differs between the look the receipt is for and the one just made: their names, [] when nothing does. */
export const changedSince = (before, after) => NAMES.filter((n) => before[n] !== after[n]);
