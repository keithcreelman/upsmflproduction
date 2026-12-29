// Finished weeks, playoff results, the regular-season standings check, and what each period on Statistics covers.
// Everything here is a made-up twelve-team league. No request leaves this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { overlay } from '../src/live/overlay.js';
import { createFinished } from '../src/live/refresh.js';
import { resultStanding } from '../src/components/game_day/playoffs/model.js';
import { playerIndex, indexForWeeks } from '../src/data/player_index.js';
import { seasonRows, bracketSide, isFinal, lastFinalWeek, currentWeek } from '../src/components/league/season_model.js';
import { standingsLine, resultsLine } from '../src/components/standings/as_of.js';
import { periodWeeks, periodLabel, inPosition, csvCell, csvText, exportRows, savedViews, saveView } from '../src/screens/statistics.js';
const IDS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(4, '0')), AT = Date.parse('2026-12-29T15:00:00Z'), ready = (data) => ({ state: 'ready', data, readAt: AT });
const POS = ['QB', 'RB', 'WR'], pid = (t, i) => String(100 + t * 10 + i), points = (week, t, i) => (i === 2 ? 5 : 10 + t + (week % 3) + i / 2);   // player 2 is on the bench
const total = (week, t) => points(week, t, 0) + points(week, t, 1);
const lineup = (week, t) => ({ week, franchiseId: IDS[t], points: total(week, t), players: [0, 1, 2].map((i) => ({ playerId: pid(t, i), points: points(week, t, i), status: i === 2 ? 'nonstarter' : 'starter' })) });
const game = (week, a, b) => { const [x, y] = a < b ? [a, b] : [b, a], p = total(week, x), q = total(week, y); return { week, franchiseA: IDS[x], franchiseB: IDS[y], pointsA: p, pointsB: q, resultA: p > q ? 'W' : 'L', resultB: p > q ? 'L' : 'W' }; };
const weeks14 = Array.from({ length: 14 }, (_, i) => i + 1), pairs = [0, 2, 4, 6, 8, 10].map((a) => [a, a + 1]);
// Seeds follow the team number, 1 to 12. The higher number always scores more, so the lower seed wins every game.
// Round 1: 3-6, 4-5 | 9-12, 10-11. Then 1 and 2 meet the winners; the losers meet for placement.
const WEEK = { 15: [[2, 5], [3, 4], [8, 11], [9, 10]], 16: [[0, 5], [1, 4], [2, 3], [6, 11], [7, 10], [8, 9]], 17: [[4, 5], [0, 1], [10, 11], [6, 7]] };
const league = (over = {}) => {
  const matchups = weeks14.flatMap((w) => pairs.map(([a, b]) => game(w, a, b)));
  return Object.freeze({ season: 2026, throughWeek: 14, snapshotDate: '2026-12-22', sourceCommitUtc: '2026-12-22T10:00:00Z', matchups,
    rows: IDS.map((franchiseId, t) => { const g = matchups.filter((x) => [x.franchiseA, x.franchiseB].includes(franchiseId)); return { franchiseId, wins: t % 2 ? 14 : 0, losses: t % 2 ? 0 : 14, ties: 0, pointsFor: weeks14.reduce((n, w) => n + total(w, t), 0), pointsAgainst: g.length }; }),
    seeds: { rows: IDS.map((franchiseId, i) => ({ franchiseId, seed: String(i + 1), order: i + 1 })) },
    postseason: { currentWeek: 16, completed: WEEK[15].map(([a, b]) => game(15, a, b)), upcoming: WEEK[16].map(([a, b]) => ({ week: 16, franchiseA: IDS[a], franchiseB: IDS[b] })) },
    postseasonLineups: { rows: IDS.map((_, t) => lineup(15, t)) },
    rosters: { season: 2026, week: 16, snapshotDate: '2026-12-22', rows: IDS.flatMap((franchiseId, t) => POS.map((position, i) => ({ playerId: pid(t, i), name: `Made ${t}-${i}`, position, nflTeam: 'SEA', franchiseId, rosterStatus: 'ROSTER' }))) },
    contracts: { rows: [] }, injuries: { rows: [] }, market: { rows: [] },
    playerScores: { throughWeek: 14, rows: IDS.flatMap((_, t) => POS.map((__, i) => ({ playerId: pid(t, i), weeks: weeks14.map((w) => points(w, t, i)) }))), lineups: weeks14.flatMap((w) => IDS.map((_, t) => lineup(w, t))) }, ...over });
};
/** A week as the live read gives it. */
const answer = (week, { scored = true } = {}) => {
  const side = (t, o) => ({ id: IDS[t], score: scored ? total(week, t) : null, result: scored ? (total(week, t) > total(week, o) ? 'W' : 'L') : null, starters: null, players: scored ? lineup(week, t).players.map((p) => ({ id: p.playerId, score: p.points, status: p.status })) : null });
  const idle = IDS.map((_, t) => t).filter((t) => !WEEK[week].flat().includes(t));
  return { week, games: WEEK[week].map(([a, b]) => [side(a, b), side(b, a)]), withoutOpponent: idle.map((t) => ({ ...side(t, t), result: null })) };
};
const complete = (lastCompleteWeek) => ready({ week: 16, teams: {}, lastCompleteWeek });
const table = (s, extra = []) => ready({ weekly: [...s.matchups.flatMap((g) => [{ w: g.week, fid: g.franchiseA, ts: g.pointsA, opp: g.franchiseB, os: g.pointsB, po: 0 }, { w: g.week, fid: g.franchiseB, ts: g.pointsB, opp: g.franchiseA, os: g.pointsA, po: 0 }]), ...extra],
  rows: IDS.map((franchise_id, i) => ({ franchise_id, playoff_seed: i < 6 ? i + 1 : null })) });
const final16 = () => ({ games: complete(16), weeks: { 16: ready(answer(16)), 17: ready(answer(17, { scored: false })) } });
const regular = (i) => i.players.map((p) => [p.id, p.games, p.points, p.ppg, p.pointsRank?.rank, p.ppgRank?.rank]);

test('a week that isn’t final everywhere changes nothing', () => {
  const s = league(), next = overlay(s, { games: ready({ week: 16, teams: {}, lastCompleteWeek: 15, latestFinalWeek: 16 }), weeks: { 16: ready(answer(16)) } });
  assert.equal(next.postseason, s.postseason); assert.equal(next.postseasonLineups, s.postseasonLineups); assert.equal(next.live.weeks, AT); assert.equal(next.notUpdated.weeks, undefined);
  assert.equal(isFinal(next, 16), false); assert.equal(playerIndex(next).through, 15); assert.match(resultsLine(next), /^Results through Week 15 as of .* ET · read Dec 22, 2026 · Week 15 is unofficial, read before corrections closed Thu, Dec 24$/);
  for (const bad of [14, null, 'x']) { const kept = overlay(s, { games: complete(bad) }); assert.equal(kept.live.weeks, undefined); assert.ok(kept.notUpdated.weeks); assert.equal(kept.postseason, s.postseason); assert.match(resultsLine(kept), /through Week 15 · read Dec 22, 2026 · Week 15 is unofficial/); }
});
test('a finished week adds its results, its lineups and the next pairings', () => {
  const s = league(), frozen = JSON.stringify(s), next = overlay(s, final16());
  assert.equal(JSON.stringify(s), frozen); assert.equal(next.live.weeks, AT); assert.equal(next.notUpdated.pairings, undefined);
  assert.equal(lastFinalWeek(next), 16); assert.equal(currentWeek(next), 17);
  assert.equal(next.postseason.completed.length, 10); assert.equal(next.postseason.upcoming.length, 4);
  const champ = bracketSide(next, 'championship'); assert.equal(champ.rounds[1].games.every((g) => g.status === 'final'), true);
  assert.deepEqual(champ.rounds[2].games[0].slots.map((x) => x.franchiseId).sort(), ['0005', '0006']); assert.equal(champ.rounds[2].games[0].status, 'open');
  const p = playerIndex(next).byId.get(pid(0, 0)); assert.equal(p.weeks.length, 16); assert.equal(p.weeks[15], points(16, 0, 0)); assert.equal(p.lineups[15].started, true);
});
test('a finished playoff week for free agents: used only when it agrees with that week’s results, and never in the way of them', () => {
  const s = league({ everyone: { readAt: '2026-12-23T16:00:00Z', throughWeek: 15, checkedScores: 1, rows: [{ playerId: '900', weeks: Array(15).fill(20) }] }, market: { rows: [{ playerId: '900', name: 'Made Free', position: 'QB', nflTeam: 'BUF' }] },
    projections: { week: 16, readAt: '2026-12-23T16:00:00Z', rows: [{ playerId: '900', points: 9.5 }] } });
  const scores = (over = {}) => ({ ...Object.fromEntries(Array.from({ length: 900 }, (_, i) => [String(5000 + i), i % 30])), ...Object.fromEntries(IDS.flatMap((_, t) => [0, 1, 2].map((i) => [pid(t, i), points(16, t, i)]))), 900: 31.5, ...over });
  const next = overlay(s, { ...final16(), allScores: { 16: ready({ week: 16, players: scores() }) } }), p = playerIndex(next).byId.get('900');
  assert.deepEqual([next.everyone.throughWeek, p.weeks.length, p.weeks[15], playerIndex(next).everyoneThrough], [16, 16, 31.5, 16]);
  assert.equal(playerIndex(next).projections, null, 'Week 16’s projections are gone once Week 16 is final');
  const plain = playerIndex(overlay(league(), final16())), now = playerIndex(next); for (const id of plain.byId.keys()) assert.deepEqual([now.byId.get(id).points, now.byId.get(id).weeks], [plain.byId.get(id).points, plain.byId.get(id).weeks], 'nobody’s recorded weeks change');
  for (const bad of [{ state: 'failed', data: null }, ready({ week: 15, players: scores() }), ready({ week: 16, players: scores({ [pid(0, 0)]: 1 }) }), ready({ week: 16, players: { 900: 31.5 } }), ready({ week: 16, players: scores({ 5000: '3' }) })]) {
    const x = overlay(s, { ...final16(), allScores: { 16: bad } }); assert.equal(x.everyone, s.everyone); assert.equal(lastFinalWeek(x), 16); assert.equal(x.notUpdated.weeks, undefined); assert.deepEqual([playerIndex(x).byId.get('900').weeks.length, playerIndex(x).everyoneThrough], [15, 15]);
  }
});
test('the last week becomes final, and there is no week after it', () => {
  const next = overlay(league(), { games: complete(17), weeks: { 16: ready(answer(16)), 17: ready(answer(17)) }, liveScores: ready({ week: 17, games: [] }) });
  assert.equal(isFinal(next, 17), true); assert.equal(currentWeek(next), 17); assert.equal(next.postseason.upcoming.length, 0); assert.equal(next.liveWeek, undefined); assert.equal(next.notUpdated.week, undefined);
  assert.equal(bracketSide(next, 'championship').rounds[2].games[0].slots.find((x) => x.result === 'W').franchiseId, '0006');
});
test('a finished week that is malformed is left out whole, and says so', () => {
  const s = league(), breaks = { week: (d) => { d.week = 15; }, team: (d) => { d.withoutOpponent.pop(); d.games.pop(); }, twice: (d) => { d.games[0][0].id = d.games[1][0].id; }, score: (d) => { d.games[0][0].score = null; },
    total: (d) => { d.games[0][0].players[0].score += 1; }, result: (d) => { d.games[0][0].result = d.games[0][1].result; }, lineups: (d) => { d.games[0][0].players = null; }, player: (d) => { d.games[0][0].players[0] = { ...d.games[0][1].players[0] }; },
    pairing: (d) => { const [a, b] = [d.games[0][1], d.games[1][1]]; d.games[0][1] = b; d.games[1][1] = a; } };
  for (const [name, change] of Object.entries(breaks)) {
    const reads = final16(); change(reads.weeks[16].data); const next = overlay(s, reads);
    assert.match(next.notUpdated.weeks ?? '', /^week 16/, name); assert.equal(next.live.weeks, undefined, name); assert.equal(next.postseason, s.postseason, name); assert.equal(next.postseasonLineups, s.postseasonLineups, name);
  }
  const lost = overlay(s, { games: complete(16), weeks: {} }); assert.equal(lost.notUpdated.weeks, 'week 16 not read'); assert.match(resultsLine(lost), /through Week 15 · read Dec 22, 2026 · Week 15 is unofficial, .* · Week 16 is final but didn’t load/);
  // a bad later week leaves the good one before it
  const reads = { games: complete(17), weeks: { 16: ready(answer(16)), 17: ready(answer(17)) } }; reads.weeks[17].data.games[0][0].score = null; const part = overlay(s, reads);
  assert.equal(lastFinalWeek(part), 16); assert.match(part.notUpdated.weeks, /^week 17/); assert.equal(part.live.weeks, AT);
});
test('next pairings that don’t follow from the brackets aren’t shown', () => {
  const reads = final16(); reads.weeks[17].data.games[0][0].id = '0003'; const next = overlay(league(), reads);
  assert.match(next.notUpdated.pairings, /pairings/); assert.equal(next.postseason.upcoming.length, 0); assert.equal(lastFinalWeek(next), 16);
  // the bracket still names who is certain to play
  assert.deepEqual(bracketSide(next, 'championship').rounds[2].games[0].slots.map((x) => x.franchiseId).sort(), ['0005', '0006']);
});
test('standings: a match is final, a difference keeps the saved copy and says so', () => {
  const s = league(), extra = [{ w: 15, fid: '0003', ts: 999, opp: '0006', os: 1, po: 1 }, { w: 15, fid: '0009', ts: 999, opp: '0012', os: 1, po: null }];
  const same = overlay(s, { standings: table(s, extra) }); assert.equal(same.live.standings, AT); assert.match(standingsLine(same), /^Regular season final, Weeks 1 to 14 · checked against MFL/); assert.equal(same.rows, s.rows);
  const change = [(d) => { d.weekly[0].ts += 0.1; }, (d) => { d.rows[0].playoff_seed = 2; d.rows[1].playoff_seed = 1; }];
  for (const c of change) { const r = table(s); c(r.data); const next = overlay(s, { standings: r }); assert.equal(next.notUpdated.standings, 'standings differ'); assert.equal(next.live.standings, undefined); assert.equal(next.rows, s.rows); assert.match(standingsLine(next), /as of Dec 22, 2026 · MFL’s standings read differently now/); }
  for (const c of [(d) => { d.weekly.pop(); }, (d) => { d.weekly[0].po = null; }, (d) => { d.weekly = null; }, (d) => { d.weekly_errors = { weekly: 'x' }; }]) { const r = table(s); c(r.data); assert.ok(overlay(s, { standings: r }).notUpdated.standings); }
  assert.match(standingsLine(overlay(s, {})), /from MFL as of Dec 22, 2026$/);
});
test('playoff weeks never reach a regular-season figure', () => {
  const s = league(), before = playerIndex(league({ postseason: { ...s.postseason, currentWeek: 15, completed: [] }, postseasonLineups: { rows: [] } })), next = overlay(s, final16()), after = playerIndex(next);
  assert.equal(before.through, 14); assert.equal(after.through, 16); assert.equal(after.regularThrough, 14); assert.equal(after.ppgMinimum, 7);
  assert.deepEqual(regular(after), regular(before)); assert.deepEqual(seasonRows(next), seasonRows(s)); assert.equal(next.throughWeek, 14); assert.equal(next.playerScores, s.playerScores);
  const p = after.byId.get(pid(3, 0)), last = [13, 14, 15, 16].map((w) => points(w, 3, 0)); assert.equal(p.lastFour, last.reduce((a, b) => a + b) / 4); assert.notEqual(p.lastFour, before.byId.get(p.id).lastFour);
});
test('each period covers its own weeks, with games, averages and ranks worked out for them', () => {
  const index = playerIndex(overlay(league(), final16())), at = (kind, more) => periodWeeks(index, { kind, ...more });
  assert.deepEqual([at('regular'), at('last4'), at('playoffs'), at('all'), at('range', { from: 3, to: 5 })], [[1, 14], [13, 16], [15, 16], [1, 16], [3, 5]].map(([from, to]) => ({ from, to })));
  for (const bad of [{ from: 5, to: 3 }, { from: 1, to: 17 }, {}]) assert.equal(at('range', bad), null);
  assert.equal(periodLabel(index, { kind: 'last4' }), 'Last 4 weeks · Weeks 13–16'); assert.equal(periodLabel(index, { kind: 'regular' }), 'Regular season · Weeks 1–14');
  assert.deepEqual(regular(indexForWeeks(index, 1, 14)), regular(index));
  const four = indexForWeeks(index, 13, 16), p = four.byId.get(pid(3, 0)); assert.equal(four.ppgMinimum, 2); assert.equal(p.games, 4); assert.equal(p.points, [13, 14, 15, 16].reduce((n, w) => n + points(w, 3, 0), 0)); assert.equal(p.pointsRank.of, 12); assert.deepEqual(p.finishes.map((f) => f.week), [13, 14, 15, 16]);
  const early = playerIndex(league({ postseason: { currentWeek: 15, completed: [], upcoming: [] }, postseasonLineups: { rows: [] } })); assert.equal(periodWeeks(early, { kind: 'playoffs' }), null); assert.equal(periodWeeks(early, { kind: 'all' }), null);
});
test('flex groups, exports and saved views', () => {
  assert.deepEqual(['QB', 'RB', 'WR', 'TE', 'PK', 'DL', 'LB', 'DB'].filter((p) => inPosition(p, 'Flex-O')), ['RB', 'WR', 'TE']); assert.deepEqual(['TE', 'DL', 'LB', 'DB', 'PN'].filter((p) => inPosition(p, 'Flex-IDP')), ['DL', 'LB', 'DB']);
  assert.deepEqual(['=1+1', '+a', '-a', '@a'].map(csvCell), ["'=1+1", "'+a", "'-a", "'@a"]); assert.equal(csvCell(-1.5), '-1.5'); assert.equal(csvCell(null), ''); assert.equal(csvCell(0), '0'); assert.equal(csvCell('a "b", c'), '"a ""b"", c"');
  const rows = exportRows({ title: 'T', asOf: 'Scores final through Week 15', columns: [{ label: 'Cmp' }, { label: 'Pts', csv: (r) => r.v }], rows: [{ v: 1 }, { v: null }] });
  assert.deepEqual(rows[1], ['Scores final through Week 15']); assert.deepEqual(rows.slice(4), [['Pts'], [1], [null]]); assert.ok(csvText(rows).startsWith('\ufeffT\r\n'));
  const kept = new Map(), box = { get: (k, d) => kept.get(k) ?? d, set: (k, v) => kept.set(k, v) }, view = (name, over) => ({ name, section: 'Player stats', pos: 'Flex-O', team: 'all', minimum: true, period: { kind: 'last4' }, hidden: ['low'], sort: { key: 'ppg', dir: 'desc' }, ...over });
  assert.equal(saveView('0001', view('Mine'), box), true); saveView('0001', view('Mine', { pos: 'QB' }), box); assert.deepEqual(savedViews('0001', box).map((v) => v.pos), ['QB']); assert.deepEqual(savedViews('0002', box), []);
  for (const bad of [{ section: 'Nope' }, { pos: 'XX' }, { period: null }, { sort: null }]) box.set('statsViews.0003', [view('Bad', bad)]), assert.deepEqual(savedViews('0003', box), []);
  for (let i = 0; i < 19; i++) saveView('0001', view('V' + i), box); assert.equal(saveView('0001', view('One more'), box), false);
});
test('a playoff week read before its corrections closed is read once more after, and only the same winners go in', async () => {
  const s = league(), asked = [], THU = Date.parse('2026-12-24T17:00:00Z'), at = (now, week15 = answer(15)) => { asked.length = 0; return createFinished({ built: s, now: () => now, load: async (name, args) => { asked.push(name + (args.week ?? '')); return name === 'games' ? complete(15) : name === 'standings' ? table(s) : name === 'scores' ? { ...ready(week15), readAt: now } : ready({ week: args.week, games: [] }); } }).read(true); };
  assert.equal(resultStanding(s, 15).state, 'provisional'); await at(THU - 1); assert.ok(!asked.includes('scores15'), 'not before they close');
  const next = overlay(s, await at(THU + 1000)); assert.ok(asked.includes('scores15')); assert.equal(resultStanding(next, 15).state, 'official'); assert.deepEqual(next.postseason, { ...s.postseason, completed: next.postseason.completed }); assert.equal(next.postseason.completed.length, 4); assert.equal(next.postseasonLineups.rows.length, 12);
  const up = answer(15), t = up.games[0][1], p = t.players.find((x) => x.status === 'starter'); p.score += 2; t.score += 2;   // a correction that changes a score
  const more = overlay(s, await at(THU + 1000, up)), was = (l) => l.postseason.completed.flatMap((g) => [g.pointsA, g.pointsB]).reduce((a, b) => a + b, 0); assert.equal(was(more).toFixed(1), (was(s) + 2).toFixed(1)); assert.equal(resultStanding(more, 15).state, 'official');
  const turned = answer(15), [a, b] = turned.games[0], q = a.players.find((x) => x.status === 'starter'); q.score += 50; a.score += 50; a.result = 'W'; b.result = 'L';
  const kept = overlay(s, await at(THU + 1000, turned)); assert.equal(kept.postseason, s.postseason); assert.equal(resultStanding(kept, 15).state, 'provisional', 'a turned game waits for a new copy');
});
test('a finished week is asked for once a visit, and a later failed read never takes it back', async () => {
  const s = league(), asked = []; let up = true, done = 15;
  const load = async (name, args) => { asked.push(name + (args.week ?? '')); if (!up) return { state: 'failed', data: null, readAt: null };
    return name === 'games' ? complete(done) : name === 'standings' ? table(s) : name === 'scores' ? ready(answer(args.week, { scored: args.week <= done })) : ready({ week: args.week, games: [] }); };
  const memory = {}, f = createFinished({ built: s, load, now: () => Date.parse('2026-12-23T12:00:00Z') }), round = async () => { asked.length = 0; const reads = await f.read(true), next = overlay(s, reads, { memory }); f.accept(next, reads); return next; };
  assert.equal(lastFinalWeek(await round()), 15); assert.deepEqual(asked.sort(), ['games16', 'liveScores16', 'standings']);
  done = 16; const next = await round(); assert.equal(lastFinalWeek(next), 16); assert.equal(next.liveWeek.week, 17); assert.ok(asked.includes('scores16') && asked.includes('scores17') && !asked.includes('standings'));
  const again = await round(); assert.equal(lastFinalWeek(again), 16); assert.ok(!asked.includes('scores16'));
  up = false; const down = await round(); assert.equal(lastFinalWeek(down), 16); assert.equal(down.live.standings, AT); assert.equal(down.notUpdated.weeks, 'not read'); assert.equal(down.postseason.completed.length, 10); assert.equal(down.postseason.upcoming.length, 4);
});
