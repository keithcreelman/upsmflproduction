// A made-up twelve-team league in its regular season, for the tests only. Every team meets two others a week with one score, as UPS teams do.
// league({through}) is the saved copy after that many finished weeks; server(…) answers the site's reads and can move on, be wrong or be down.
export const IDS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(4, '0')), LAST = 14, AT = Date.parse('2027-10-10T18:00:00Z');
export const POS = ['QB', 'RB', 'WR'], CLUBS = ['SEA', 'BUF', 'DAL'], pid = (t, i) => String(100 + t * 10 + i);
const NOW = { at: AT };
export const ready = (data, more) => ({ state: 'ready', data, readAt: NOW.at, why: '', ...more }), failed = () => ({ state: 'failed', data: null, readAt: null });
// one round of a round robin: week w uses rounds w and w + 1
const ring = IDS.map((_, i) => i).slice(1), round = (n) => { const r = [...ring.slice(n % 11), ...ring.slice(0, n % 11)], all = [0, ...r]; return Array.from({ length: 6 }, (_, i) => [all[i], all[11 - i]].sort((a, b) => a - b)); };
export const pairsOf = (week) => [...round(week), ...round(week + 1)];
const order = (list) => list.sort((a, b) => a.franchiseA.localeCompare(b.franchiseA) || a.franchiseB.localeCompare(b.franchiseB));
export const scheduleFrom = (week) => ({ lastRegularWeek: LAST, games: Array.from({ length: LAST - week + 1 }, (_, i) => week + i).flatMap((w) => order(pairsOf(w).map(([a, b]) => ({ week: w, franchiseA: IDS[a], franchiseB: IDS[b] })))) });
/** What one player scored in a week. Player 2 sits on the bench. Teams 1 and 2 are level in Week 3, where they are paired for the tie test. */
export const scored = (week, t, i, fix = {}) => fix[`${week}|${t}|${i}`] ?? (i === 2 ? 5 : 10 + ((t * 7 + week * 5) % 12) + i / 2);
export const total = (week, t, fix) => Math.round((scored(week, t, 0, fix) + scored(week, t, 1, fix)) * 10) / 10;
const word = (a, b) => (a > b ? 'W' : a < b ? 'L' : 'T');
export const game = (week, a, b, fix) => { const x = total(week, a, fix), y = total(week, b, fix); return { week, franchiseA: IDS[a], franchiseB: IDS[b], pointsA: x, pointsB: y, resultA: word(x, y), resultB: word(y, x) }; };
export const gamesThrough = (n, fix) => Array.from({ length: n }, (_, i) => i + 1).flatMap((w) => order(pairsOf(w).map(([a, b]) => game(w, a, b, fix))));
export const lineup = (week, t, fix) => ({ week, franchiseId: IDS[t], points: total(week, t, fix), players: [0, 1, 2].map((i) => ({ playerId: pid(t, i), points: scored(week, t, i, fix), status: i === 2 ? 'nonstarter' : 'starter' })) });
/** Each team's record, worked out here on its own and not by the code under test. */
export const recordsThrough = (n, fix) => IDS.map((franchiseId, t) => {
  let wins = 0, losses = 0, ties = 0, tenths = 0, against = 0, played = 0;
  for (let w = 1; w <= n; w++) { tenths += Math.round(total(w, t, fix) * 10); for (const [a, b] of pairsOf(w)) if (a === t || b === t) { const o = a === t ? b : a, x = total(w, t, fix), y = total(w, o, fix); played++; against += Math.round(y * 10); if (x > y) wins++; else if (x < y) losses++; else ties++; } }
  return { franchiseId, wins, losses, ties, pointsFor: tenths / 10, pointsAgainst: played ? Math.round((against * 10) / played) / 100 : null };
});
export function league(through, { fix = {}, ...over } = {}) {
  const weeks = Array.from({ length: through }, (_, i) => i + 1), people = IDS.flatMap((franchiseId, t) => POS.map((position, i) => ({ franchiseId, playerId: pid(t, i), name: `Made ${t} ${i}`, position, nflTeam: CLUBS[i], rosterStatus: 'ROSTER' })));
  return Object.freeze({ season: 2027, throughWeek: through, snapshotDate: '2027-10-05', sourceCommitUtc: '2027-10-05T15:00:00Z', matchups: gamesThrough(through, fix), rows: recordsThrough(through, fix), schedule: scheduleFrom(through + 1),
    rosters: { season: 2027, week: through + 1, snapshotDate: '2027-10-05', rows: people }, contracts: { rows: [], summaries: [] }, injuries: { snapshotDate: '2027-10-05', rows: [] }, market: { rows: [{ playerId: '900', name: 'Made Free', position: 'QB', nflTeam: 'SEA' }] },
    playerScores: { throughWeek: through, rows: people.map((p, k) => { const got = weeks.map((w) => scored(w, Math.floor(k / 3), k % 3, fix)), points = Math.round(got.reduce((n, v) => n + v * 10, 0)) / 10; return { playerId: p.playerId, weeks: got, scoredWeeks: through, points: through ? points : null, ppg: through ? points / through : null }; }),
      lineups: weeks.flatMap((w) => IDS.map((_, t) => lineup(w, t, fix))) },
    everyone: { throughWeek: through, readAt: '2027-10-05T15:00:00Z', rows: through ? [...people.map((p, k) => ({ playerId: p.playerId, weeks: weeks.map((w) => scored(w, Math.floor(k / 3), k % 3, fix)) })), { playerId: '900', weeks: weeks.map(() => 20) }] : [] }, ...over });
}
/** One week's results as the site's own read gives them: a team is listed once for each opponent. */
export function results(week, { fix, pairs = pairsOf(week), idle = [], open = false } = {}) {
  const side = (t, o) => { const x = total(week, t, fix); return { id: IDS[t], score: open ? null : x, result: open || o === null ? null : word(x, total(week, o, fix)), starters: null, players: open ? null : lineup(week, t, fix).players.map((p) => ({ id: p.playerId, score: p.points, status: p.status })) }; };
  return { week, games: pairs.map(([a, b]) => [side(a, b), side(b, a)]), withoutOpponent: idle.map((t) => side(t, null)) };
}
/** The league's own standings table through one week. seeds: the league's order of teams, once the regular season is complete. */
export function table(through, { fix, seeds = null } = {}) {
  const rows = recordsThrough(through, fix).map((r) => ({ franchise_id: r.franchiseId, h2h_w: r.wins, h2h_l: r.losses, h2h_t: r.ties, playoff_seed: null })), at = new Map(rows.map((r) => [r.franchise_id, r]));
  return { standings_basis: 'regular_season_ladder', regular_season: { status: 'ok', through_week: through, last_regular_season_week: LAST, complete: through === LAST, unresolved: [] },
    weekly: gamesThrough(through, fix).flatMap((g) => [{ w: g.week, fid: g.franchiseA, opp: g.franchiseB, ts: g.pointsA, os: g.pointsB, po: 0 }, { w: g.week, fid: g.franchiseB, opp: g.franchiseA, ts: g.pointsB, os: g.pointsA, po: 0 }]),
    rows: seeds ? seeds.map((t, i) => ({ ...at.get(IDS[t]), playoff_seed: i < 6 ? i + 1 : null })) : rows };
}
/** Teams by All-Play over the regular season, best first: a legal order for the league's own seeds. */
export function byAllPlay(fix) {
  const worth = IDS.map((_, t) => Array.from({ length: LAST }, (_, k) => k + 1).reduce((n, w) => n + IDS.reduce((m, __, o) => m + (o === t ? 0 : total(w, t, fix) > total(w, o, fix) ? 2 : total(w, t, fix) === total(w, o, fix) ? 1 : 0), 0), 0));
  return IDS.map((_, t) => t).sort((a, b) => worth[b] - worth[a] || a - b);
}
/** Round 1 by the seeds: 3 v 6 and 4 v 5 on each side; the first two of each side are idle. */
export const roundOne = (seeds) => ({ pairs: [[2, 5], [3, 4], [8, 11], [9, 10]].map(([a, b]) => [seeds[a], seeds[b]]), idle: [0, 1, 6, 7].map((i) => seeds[i]) });
const KICKOFF = AT / 1000 - 3600;
export const nfl = (week, { lastComplete, teams } = {}) => ({ week, lastCompleteWeek: lastComplete, teams: teams ?? Object.fromEntries(CLUBS.map((c) => [c, { opp: 'KC', isHome: true, kickoff: KICKOFF, status: 'live' }])) });
/** This week as it stands: every player's clock and points come from line(t, i). */
export function live(week, line = () => ({ points: 0, secondsLeft: 3600 }), { pairs = pairsOf(week) } = {}) {
  const side = (t) => { const players = [0, 1, 2].map((i) => ({ id: pid(t, i), starter: i < 2, points: null, secondsLeft: null, ...line(t, i) })), on = players.filter((p) => p.starter), score = Math.round(on.reduce((n, p) => n + (p.points === null ? 0 : p.points * 10), 0)) / 10;
    const started = score !== 0 || players.some((p) => p.secondsLeft !== null && p.secondsLeft < 3600); return { id: IDS[t], started, score: started ? score : null, secondsLeft: 0, playing: on.filter((p) => p.secondsLeft > 0 && p.secondsLeft < 3600).length, toPlay: on.filter((p) => p.secondsLeft === 3600).length, players }; };
  return { week, games: pairs.map(([a, b]) => [side(a), side(b)]), withoutOpponent: [] };
}
export const everyScore = (week, fix) => ({ week, players: { ...Object.fromEntries(Array.from({ length: 600 }, (_, i) => [String(5000 + i), i % 30])), ...Object.fromEntries(IDS.flatMap((_, t) => [0, 1, 2].map((i) => [pid(t, i), scored(week, t, i, fix)]))), 900: 31.5 } });
export const projected = (week) => ({ week, players: { ...Object.fromEntries(Array.from({ length: 400 }, (_, i) => [String(5000 + i), 1])), ...Object.fromEntries(IDS.flatMap((_, t) => [0, 1, 2].map((i) => [pid(t, i), 12]))) } });
/** A league that answers. done: the last week that is final everywhere. listed: the last week in its standings table. down: reads that fail. */
export function server(start = {}) {
  const S = { done: 0, listed: null, fix: {}, tableFix: null, seeds: null, down: new Set(), asked: [], change: {}, line: undefined, teams: undefined, ...start };
  S.load = async (name, args = {}) => {
    S.asked.push(name + (args.week ?? '')); if (S.down.has(name) || S.down.has(name + (args.week ?? ''))) return failed();
    const w = args.week, post = S.seeds && w === LAST + 1 ? roundOne(S.seeds) : {}, say = (d) => { S.change[name]?.(d, w); return ready(d); };
    if (name === 'games') return say(nfl(w, { lastComplete: S.done, teams: S.teams }));
    if (name === 'scores') return say(results(w, { fix: S.fix, open: w > S.done, ...post }));
    if (name === 'allScores') return say(everyScore(w, S.fix)); if (name === 'projections') return say(projected(w));
    if (name === 'liveScores') return say(live(w, S.line, post.pairs ? { pairs: post.pairs } : {}));
    if (name === 'standings') { const n = Math.min(S.listed ?? S.done, LAST); return n ? say(table(n, { fix: S.tableFix ?? S.fix, seeds: n === LAST ? S.seeds : null })) : failed(); }
    return failed();
  };
  S.clock = NOW; return S;
}
