// The regular season, played live: from Week 1 through the last regular week and into the brackets, one finished week at a time and never out of order.
// Everything is a made-up league (tests/lib/regular_league.mjs). No request leaves this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { overlay } from '../src/live/overlay.js';
import { createFinished } from '../src/live/refresh.js';
import { playerIndex } from '../src/data/player_index.js';
import { currentWeek, lastFinalWeek, isFinal, openWeek, lastWeek, allGames, seasonRows, weekName, isPostseason, bracketSide, weekState, scoreSoFar, meetings, pathOf } from '../src/components/league/season_model.js';
import { standingsLine, resultsLine, weeksText, gamesLine, scoresLine } from '../src/components/standings/as_of.js';
import { homeFacts } from '../src/components/home/home_league.js';
import { leagueAlerts } from '../src/data/alerts_league.js';
import { tagBoard } from '../src/data/tag_plan.js';
import { teamWeek } from '../src/components/game_day/matchup.js';
import { IDS, LAST, AT, league, server, ready, results, live, nfl, pairsOf, pid, recordsThrough, byAllPlay, scored, total, scheduleFrom, everyScore } from './lib/regular_league.mjs';
/** One visit to the site: each round reads and applies, the way src/live/refresh.js does. */
function visit(built, S) {
  const memory = {}, f = createFinished({ built, load: S.load, now: () => S.clock.at });
  return async () => { S.asked.length = 0; const reads = await f.read(true), next = overlay(built, reads, { memory }); f.accept(next, reads); return next; };
}
const record = (s) => s.rows.map((r) => ({ franchiseId: r.franchiseId, wins: r.wins, losses: r.losses, ties: r.ties, pointsFor: r.pointsFor, pointsAgainst: r.pointsAgainst }));
const ids = (list) => list.map((g) => `${g.franchiseA}-${g.franchiseB}`).sort();
const pairs = (week) => pairsOf(week).map(([a, b]) => `${IDS[a]}-${IDS[b]}`).sort();
const later = async (S, ms, f) => { S.clock.at += ms; try { return await f(); } finally { S.clock.at -= ms; } };

test('Week 1, with nothing finished: its pairings, its scores and its projections, and no record is made up', async () => {
  const s = league(0), S = server({ line: (t, i) => (t === 0 && i === 0 ? { points: 6.5, secondsLeft: 1800 } : { points: 0, secondsLeft: 3600 }) }), next = await visit(s, S)();
  assert.equal(currentWeek(s), 1); assert.equal(currentWeek(next), 1); assert.equal(openWeek(next), 1); assert.equal(lastFinalWeek(next), 0); assert.equal(lastWeek(next), LAST);
  assert.deepEqual(ids(allGames(next).filter((g) => g.week === 1)), pairs(1)); assert.equal(weekName(next, 1), 'Regular season'); assert.equal(isPostseason(next, 1), false);
  assert.equal(next.liveWeek.teams.length, 12, 'a team with two opponents is listed once'); assert.equal(weekState(next, 1), 'on'); assert.deepEqual(scoreSoFar(next, 1, '0001'), { started: true, points: 6.5, words: null }); assert.deepEqual(scoreSoFar(next, 1, '0002'), { started: false, points: null, words: 'Not started' });
  assert.equal(playerIndex(next).projections.week, 1); assert.equal(playerIndex(next).byId.get(pid(0, 0)).projected, 12);
  assert.ok(!S.asked.includes('standings'), 'there is no table to ask for yet'); assert.deepEqual(next.notUpdated, { teams: 'not read', injuries: 'not read' });
  const rows = seasonRows(next); assert.ok(rows.every((r) => r.wins + r.losses + r.ties === 0 && r.recordPct === null && r.allPlayPct === null && r.recordRank === null && r.perWeek === null && r.highWeeks.length === 0));
  assert.equal(standingsLine(next), 'No week is final yet, so every team is level'); assert.match(resultsLine(next), /no week is final yet$/); assert.equal(weeksText(1, 0), 'no finished weeks yet'); assert.match(scoresLine(playerIndex(next)), /^Scores: no finished weeks yet/);
  const p = playerIndex(next).byId.get(pid(0, 0)); assert.deepEqual([p.games, p.points, p.ppg, p.pointsRank], [0, null, null, null]); assert.equal(tagBoard(next, 2028).ranks, null, 'no tag rank before a week is played');
});
test('a copy without the remaining schedule stays as it was: no current week, no live scores', async () => {
  const { schedule, ...s } = league(4), S = server({ done: 4 }), next = await visit(s, S)(); assert.deepEqual(S.asked, []); assert.equal(currentWeek(next), 4); assert.equal(openWeek(next), null); assert.equal(next.liveWeek, undefined); assert.ok(next.notUpdated.week); assert.equal(lastWeek(next), 4);
  // a schedule that isn't whole is no schedule: a week missing, a team left out, a pairing twice, one that points at nobody
  const cut = [(g) => g.filter((x) => x.week !== 7), (g) => g.filter((x) => x.week !== 5 || (x.franchiseA !== '0001' && x.franchiseB !== '0001')), (g) => [...g, g[0]], (g) => [{ ...g[0], franchiseB: '0099' }, ...g.slice(1)], (g) => [{ ...g[0], franchiseA: g[0].franchiseB, franchiseB: g[0].franchiseA }, ...g.slice(1)], () => null];
  for (const c of cut) assert.equal(currentWeek({ ...s, schedule: { ...schedule, games: c(schedule.games) } }), 4); assert.equal(currentWeek({ ...s, schedule }), 5); assert.equal(currentWeek({ ...s, schedule: scheduleFrom(7) }), 4, 'a gap after the finished weeks');
});
test('a mid-season week becomes final: results, records, points, All-Play and the next week, all from the league’s own answers', async () => {
  const s = league(4), frozen = JSON.stringify(s), S = server({ done: 4 }), round = visit(s, S), before = await round(); assert.equal(currentWeek(before), 5); assert.equal(before.live.standings, AT); assert.match(standingsLine(before), /^Standings through Week 4 · checked against MFL/);
  assert.ok(!S.asked.includes('scores5'), 'the pairings came with the copy'); S.done = 5; const next = await round();
  assert.equal(JSON.stringify(s), frozen); assert.equal(currentWeek(next), 6); assert.equal(next.throughWeek, 5); assert.equal(next.liveWeek.week, 6); assert.deepEqual(record(next), recordsThrough(5)); assert.deepEqual(next.notUpdated, before.notUpdated);
  const rows = seasonRows(next); assert.ok(rows.every((r) => r.weekly.length === 5 && r.weekly[4] === total(5, IDS.indexOf(r.franchiseId)) && r.allPlayWins + r.allPlayLosses + r.allPlayTies === 55 && r.seed === null));
  assert.equal(allGames(next).length, LAST * 12, 'no game is counted twice'); assert.equal(teamWeek(next, '0001', 5).points, total(5, 0)); assert.equal(teamWeek(next, '0001', 5).games.length, 2);
  const p = playerIndex(next).byId.get(pid(3, 0)); assert.equal(p.weeks.length, 5); assert.equal(p.weeks[4], scored(5, 3, 0)); assert.equal(p.lineups[4].started, true); assert.equal(playerIndex(next).regularThrough, 5); assert.equal(playerIndex(next).byId.get('900').weeks[4], 31.5);
  await round(); assert.ok(!S.asked.some((x) => ['scores5', 'allScores5', 'standings'].includes(x)), 'what is final is asked for once a visit'); assert.ok(S.asked.includes('games6') && S.asked.includes('liveScores6') && !S.asked.includes('liveScores5'));
});
test('one game of a week being final is not the week being final', async () => {
  const S = server({ done: 4, change: { games: (d) => { d.latestFinalWeek = 5; } } }), next = await visit(league(4), S)(); assert.equal(isFinal(next, 5), false); assert.equal(currentWeek(next), 5); assert.ok(!S.asked.includes('scores5'));
});
test('several weeks at once go in one at a time and in order; a bad one stops there', async () => {
  const all = await visit(league(2), server({ done: 5 }))(); assert.equal(currentWeek(all), 6); assert.deepEqual(record(all), recordsThrough(5));
  const breaks = { 'a week from elsewhere': (d) => { d.week = 5; }, 'a game missing': (d) => { d.games.pop(); }, 'a pairing nobody set': (d) => { const a = d.games[0][1]; d.games[0][1] = d.games[1][1]; d.games[1][1] = a; }, 'two scores for one team': (d) => { const id = d.games[0][0].id, again = d.games.slice(1).flat().find((f) => f.id === id); again.score += 1; },
    'starters that don’t add up': (d) => { for (const f of d.games.flat()) if (f.id === '0001') f.players[0].score += 1; }, 'a result that isn’t the score': (d) => { d.games[0][0].result = d.games[0][1].result; }, 'a team without a game': (d) => { d.withoutOpponent = [{ ...d.games[0][0] }]; }, 'a score missing': (d) => { for (const f of d.games.flat()) if (f.id === '0001') f.score = null; } };
  for (const [name, bad] of Object.entries(breaks)) {
    const next = await visit(league(2), server({ done: 5, change: { scores: (d, w) => { if (w === 4) bad(d); } } }))();
    assert.equal(lastFinalWeek(next), 3, name); assert.equal(currentWeek(next), 4, name); assert.equal(next.throughWeek, 2, `${name}: the league’s table is ahead of what could be read, so nothing joins the standings`); assert.match(next.notUpdated.weeks, /^week 4/, name); assert.equal(next.liveWeek, undefined, name); assert.equal(next.playerScores.throughWeek, 3, name);
  }
});
test('partial answers: a finished week that can’t be read, and a first try that fails altogether', async () => {
  const S = server({ done: 5, down: new Set(['scores5']) }), round = visit(league(4), S), lost = await round(); assert.equal(currentWeek(lost), 5); assert.equal(lost.notUpdated.weeks, 'week 5 not read'); assert.deepEqual(record(lost), recordsThrough(4)); assert.match(resultsLine(lost), /through Week 4 .* · Week 5 is final but didn’t load$/);
  S.down.clear(); assert.equal(currentWeek(await round()), 6);
  // and once a week is in, a failed round never takes it back
  for (const n of ['games', 'liveScores', 'standings', 'projections', 'scores']) S.down.add(n); const down = await round(); assert.equal(currentWeek(down), 6); assert.deepEqual(record(down), recordsThrough(5)); assert.equal(down.notUpdated.weeks, 'not read'); assert.equal(down.notUpdated.week, 'not read'); assert.equal(down.liveWeek.week, 6, 'the last scores stay, with their own time');
  const cold = await visit(league(4), server({ done: 5, down: new Set(['games', 'liveScores', 'standings', 'projections', 'scores']) }))(); assert.equal(currentWeek(cold), 5); assert.equal(cold.liveWeek, undefined); assert.deepEqual(record(cold), recordsThrough(4));
});
test('standings wait for the league’s own table: the week moves on, the records don’t', async () => {
  const S = server({ done: 5, listed: 4 }), round = visit(league(4), S), next = await round();
  assert.equal(currentWeek(next), 6); assert.equal(isFinal(next, 5), true); assert.equal(next.throughWeek, 4); assert.deepEqual(record(next), recordsThrough(4)); assert.match(standingsLine(next), /^Standings through Week 4 · Week 5 is final but not in them yet/); assert.equal(next.notUpdated.standings, 'week 5 not in the standings');
  assert.equal(allGames(next).filter((g) => g.week === 5 && g.resultA).length, 12); assert.equal(allGames(next).length, LAST * 12); assert.ok(meetings(next, ...['franchiseA', 'franchiseB'].map((k) => next.regular.games[0][k])).some((g) => g.week === 5));
  await round(); assert.ok(!S.asked.includes('standings'), 'asked again only after half an hour'); S.listed = 5;
  await later(S, 31 * 60e3, async () => { const now = await round(); assert.ok(S.asked.includes('standings')); assert.equal(now.throughWeek, 5); assert.deepEqual(record(now), recordsThrough(5)); assert.equal(now.notUpdated.standings, undefined); });
});
test('a table that differs anywhere changes no record', async () => {
  const wrong = { 'a score': (d) => { d.weekly[0].ts += 0.1; }, 'a game missing': (d) => { d.weekly.pop(); }, 'a record': (d) => { d.rows[2].h2h_w += 1; }, 'a team missing': (d) => { d.rows.pop(); }, 'an unmarked playoff game': (d) => { d.weekly[0].po = 1; }, 'games that didn’t load': (d) => { d.weekly_errors = { weekly: 'x' }; } };
  for (const [name, bad] of Object.entries(wrong)) { const next = await visit(league(4), server({ done: 5, change: { standings: bad } }))(); assert.equal(next.throughWeek, 4, name); assert.deepEqual(record(next), recordsThrough(4), name); assert.ok(next.notUpdated.standings, name); assert.equal(next.live.standings, undefined, name); assert.equal(currentWeek(next), 6, name); }
});
test('a stat correction to a finished week: the standings hold until both answers agree, then take it in', async () => {
  const S = server({ done: 5 }), round = visit(league(4), S), fix = { '5|0|0': 40 }; assert.deepEqual(record(await round()), recordsThrough(5));
  // Week 6 ends; the league has since corrected Week 5, which was read here before the correction
  S.done = 6; S.tableFix = S.fix = fix; const held = await round(); assert.equal(held.notUpdated.standings, 'standings differ'); assert.deepEqual(record(held), recordsThrough(5), 'the last table that agreed'); assert.match(standingsLine(held), /^Standings through Week 5/);
  const next = await round(); assert.ok(S.asked.includes('scores5'), 'the corrected week is asked for again'); assert.equal(next.throughWeek, 6); assert.deepEqual(record(next), recordsThrough(6, fix)); assert.equal(teamWeek(next, '0001', 5).points, total(5, 0, fix)); assert.equal(next.notUpdated.standings, undefined);
  // a correction to a week inside the saved copy: the standings stay on that copy until it is made again, and say so
  const saved = await visit(league(4), server({ done: 5, tableFix: { '2|0|0': 40 } }))(); assert.equal(saved.notUpdated.standings, 'standings differ'); assert.deepEqual(record(saved), recordsThrough(4)); assert.equal(currentWeek(saved), 6);
});
test('a corrected week that can’t be read again keeps what was read before', async () => {
  const S = server({ done: 5 }), round = visit(league(4), S); await round(); S.done = 6; S.tableFix = { '5|0|0': 40 }; await round(); S.change.scores = (d, w) => { if (w === 5) d.games.pop(); };
  const next = await round(); assert.ok(S.asked.includes('scores5')); assert.equal(lastFinalWeek(next), 6); assert.deepEqual(record(next), recordsThrough(5));
});
test('a tie stands in the regular season', async () => {
  const [a, b] = pairsOf(5)[0], fix = Object.fromEntries([a, b].flatMap((t) => [[`5|${t}|0`, 20], [`5|${t}|1`, 10.5]])), next = await visit(league(4), server({ done: 5, fix }))(), g = next.matchups.find((x) => x.week === 5 && x.franchiseA === IDS[a] && x.franchiseB === IDS[b]);
  assert.deepEqual([g.resultA, g.resultB, g.pointsA], ['T', 'T', 30.5]); assert.deepEqual(record(next), recordsThrough(5, fix)); const r = next.rows[a]; assert.equal(r.ties, 1); assert.equal(seasonRows(next).find((x) => x.franchiseId === IDS[a]).recordPct, (r.wins + 0.5) / 10);
});
test('a bye-heavy week: a player on a bye never makes a team look started, and a starter on one is an alert', () => {
  // two of the three NFL teams are off; MFL gives a player with no game a clock at zero
  const teams = { SEA: nfl(5).teams.SEA }, line = (t, i) => (i === 0 ? { points: t === 0 ? 4 : 0, secondsLeft: t === 0 ? 1200 : 3600 } : { points: 0, secondsLeft: 0 });
  const byes = { BUF: 5, DAL: 5, SEA: 9 }, built = league(4), s = { ...built, rosters: { ...built.rosters, byes } }, next = overlay(s, { games: ready(nfl(5, { lastComplete: 4, teams })), liveScores: ready(live(5, line)) });
  const team = (id) => next.liveWeek.teams.find((x) => x.franchiseId === id); assert.deepEqual([team('0001').started, team('0001').points], [true, 4]); assert.deepEqual([team('0002').started, team('0002').points], [false, null]); assert.deepEqual(team('0002').players.map((p) => [p.state, p.points]), [['notStarted', null], ['noGame', null]]);
  const at = { ...next, live: { teams: AT }, notUpdated: {}, liveLineups: { week: 5, rows: [{ franchiseId: '0001', starters: [pid(0, 0), pid(0, 1)] }] } }; assert.equal(playerIndex(at).byId.get(pid(0, 1)).bye, 5); assert.ok(leagueAlerts(at, '0001').required.some((a) => a.key === 'bye:5'));
});
test('the scores belong to the games that were set: another pairing, or a team missing, and none are shown', () => {
  const read = (change) => { const d = live(5, () => ({ points: 3, secondsLeft: 100 })); change(d); return overlay(league(4), { games: ready(nfl(5, { lastComplete: 4 })), liveScores: ready(d) }); };
  assert.equal(read(() => {}).liveWeek.teams.length, 12);
  for (const bad of [(d) => { d.week = 6; }, (d) => { const x = d.games[0][1]; d.games[0][1] = d.games[1][1]; d.games[1][1] = x; }, (d) => { d.games = d.games.filter((g) => g.every((f) => f.id !== '0001')); }, (d) => { const f = d.games.slice(1).flat().find((x) => x.id === d.games[0][0].id); f.score = 99; }]) { const x = read(bad); assert.equal(x.liveWeek, undefined); assert.ok(x.notUpdated.week); }
});
test('the last regular week leads into the brackets, by the league’s own seeds and its own Week 15', async () => {
  const seeds = byAllPlay(), S = server({ done: 13, seeds }), round = visit(league(12), S), before = await round(); assert.equal(currentWeek(before), 14); assert.equal(weekName(before, 14), 'Regular season'); assert.equal(before.postseason, undefined); assert.equal(before.seeds, undefined);
  S.done = 14; const next = await round(); assert.equal(next.throughWeek, 14); assert.equal(currentWeek(next), 15); assert.equal(weekName(next, 15), 'Round 1'); assert.equal(isPostseason(next, 15), true); assert.deepEqual(next.notUpdated, before.notUpdated); assert.equal(next.liveWeek.week, 15);
  assert.deepEqual(next.seeds.rows.map((r) => r.franchiseId), seeds.map((t) => IDS[t])); assert.deepEqual(record(next), recordsThrough(14)); assert.equal(next.postseason.upcoming.length, 4); assert.equal(bracketSide(next, 'championship').rounds[0].games.every((g) => g.recorded && g.status === 'open'), true); assert.equal(pathOf(next, IDS[seeds[0]]).seed, 1); assert.match(standingsLine(next), /^Regular season final, Weeks 1 to 14/);
  // then the playoff path takes over, from the same copy
  S.done = 15; S.change.scores = (d, w) => { if (w === 16) { const r = results(16, { open: true }); d.games = r.games.slice(0, 0); } }; const after = await round(); assert.equal(lastFinalWeek(after), 15); assert.equal(after.postseason.completed.length, 4); assert.equal(currentWeek(after), 16); assert.deepEqual(record(after), recordsThrough(14)); assert.equal(playerIndex(after).regularThrough, 14); assert.equal(playerIndex(after).through, 15);
});
test('no brackets until the league’s table is complete and its Week 15 follows from the seeds', async () => {
  const seeds = byAllPlay(), bad = { 'not complete': (d) => { d.regular_season.complete = false; }, 'something still to settle': (d) => { d.regular_season.unresolved = [{ step: 'all_play' }]; }, 'no seeds': (d) => { for (const r of d.rows) r.playoff_seed = null; }, 'an order All-Play doesn’t give': (d) => { d.rows.splice(6, 6, ...d.rows.slice(6).reverse()); }, 'another season length': (d) => { d.regular_season.last_regular_season_week = 13; } };
  for (const [name, change] of Object.entries(bad)) { const next = await visit(league(13), server({ done: 14, seeds, change: { standings: change } }))(); assert.equal(next.throughWeek, 14, name); assert.equal(next.postseason, undefined, name); assert.equal(next.seeds, undefined, name); assert.equal(currentWeek(next), 14, name); assert.equal(next.notUpdated.pairings, 'the league’s seeds', name); }
  const swapped = await visit(league(13), server({ done: 14, seeds, change: { scores: (d, w) => { if (w === 15) d.games[0][0].id = IDS[seeds[0]]; } } }))(); assert.equal(swapped.postseason, undefined); assert.match(swapped.notUpdated.pairings, /week 15 pairings/);
  // a table that lags: the brackets wait with it, and come in when it is complete
  const S = server({ done: 14, listed: 13, seeds }), round = visit(league(13), S), wait = await round(); assert.equal(wait.postseason, undefined); assert.equal(wait.throughWeek, 13); assert.match(standingsLine(wait), /through Week 13 · Week 14 is final but not in them yet/); S.listed = 14; await later(S, 31 * 60e3, async () => { assert.equal(currentWeek(await round()), 15); });
  // opened only after Round 1 is over
  const late = await visit(league(12), server({ done: 15, seeds }))(); assert.equal(lastFinalWeek(late), 15); assert.equal(late.postseason.completed.length, 4);
  // a copy saved the day after the last regular week, with no pairings left to save
  const eve = league(14); assert.deepEqual(eve.schedule.games, []); assert.equal(currentWeek(eve), 14); assert.equal(currentWeek(await visit(eve, server({ done: 14, seeds }))()), 15);
});
test('every player’s scores one week behind: the figures stop there and the week is named, never a mix', async () => {
  const S = server({ done: 5, down: new Set(['allScores']) }), next = await visit(league(4), S)(), i = playerIndex(next); assert.equal(i.basis, 'everyone'); assert.deepEqual([i.regularThrough, i.through, i.missing], [4, 4, { from: 5, to: 5 }]); assert.deepEqual(i.byId.get(pid(0, 0)).later.map((w) => [w.week, w.points]), [[5, scored(5, 0, 0)]]);
  const bad = await visit(league(4), server({ done: 5, change: { allScores: (d) => { d.players[pid(0, 0)] += 1; } } }))(); assert.equal(bad.everyone.throughWeek, 4); assert.equal(everyScore(5).players[pid(0, 0)], scored(5, 0, 0));
});
test('Home and the date lines read right in the regular season', async () => {
  const next = await visit(league(4), server({ done: 4, line: () => ({ points: 3, secondsLeft: 900 }) }))(), f = homeFacts(next, '0001'); assert.equal(f.week, 5); assert.equal(f.path, null); assert.equal(f.games.length, 2); assert.match(gamesLine(next), /^Week 5 scores as of/); assert.match(resultsLine(next), /through Week 4/);
});
