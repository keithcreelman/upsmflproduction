// The player page's arithmetic, on made-up players. No player here is real. Every answer the page prints is checked against the approved design separately.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { place, statRows, sumBoxes, inPool, signature, logRows, sumWeeks, seasonGames, opponentText, pointsAllowed, nextGames, bioOf } from '../src/data/player_stats.js';

const row = (rows, label) => rows.find((r) => r.label === label);
test('a rank counts who is higher, a tie shares it, and a lone player has no share', () => {
  assert.deepEqual(place(10, [10, 8, 12, 10]), { rank: 2, of: 4, above: 33 }); assert.deepEqual(place(5, [5]), { rank: 1, of: 1, above: null });
});
test('statistics: nothing tried is no rate, one miss is 0.0%, and what isn’t recorded stays blank', () => {
  const rate = (t) => row(statRows('WR', t, null, 1), 'Catch rate').text;
  assert.equal(rate({ receptions: 0, targets: 0 }), null); assert.equal(rate({ receptions: 0, targets: 1 }), '0.0%'); assert.equal(rate({ receptions: 2, targets: 3 }), '66.7%'); assert.equal(rate({ targets: 3 }), null);
  assert.equal(row(statRows('WR', { targets: 3 }, null, 1), 'Receiving yards').text, null);
});
test('statistics: a rate is ranked only among players with enough tries', () => {
  const pool = [{ receptions: 9, targets: 10 }, { receptions: 1, targets: 1 }, { receptions: 5, targets: 10 }], rows = statRows('WR', pool[2], pool, 3);
  assert.deepEqual(row(rows, 'Catch rate').rank, { rank: 2, of: 2, above: 0 }); assert.equal(row(statRows('WR', pool[1], pool, 3), 'Catch rate').rank, null);
});
test('weekly sums: a missing week adds nothing and no weeks is not zero', () => {
  assert.equal(sumBoxes([]), null); assert.equal(sumBoxes([null, null]), null); assert.deepEqual(sumBoxes([{ targets: 2, team: 'NE' }, null, { targets: 0, sacks: 1 }]), { targets: 2, sacks: 1 });
  assert.equal(inPool({ players: [] }, '1')?.totals ?? null, null);
});
const schedule = { fullNflSchedule: { nflSchedule: [
  { week: '1', matchup: [{ kickoff: '1', gameSecondsRemaining: '0', team: [{ id: 'NEP', isHome: '0', score: '10' }, { id: 'SEA', isHome: '1', score: '13' }] }] },
  { week: '2', matchup: { kickoff: '2', gameSecondsRemaining: '3600', team: [{ id: 'NEP', isHome: '1', score: '' }, { id: 'SEA', isHome: '0', score: '' }] } }] } };
test('NFL games: both sides, a result only when it is final, and an unreadable schedule is refused', () => {
  const g = seasonGames(schedule), ne = Object.values(g.byTeam).find((l) => l[0].opponent === 'SEA');
  assert.deepEqual(ne.map((x) => [x.week, opponentText(x), x.us, x.final]), [[1, 'at SEA', 10, true], [2, 'vs SEA', null, false]]); assert.equal(seasonGames({}), null);
});
const player = (o) => ({ id: '1', pos: 'WR', team: 'SEA', later: [], finishes: [1, 2, 3].map((week) => ({ week, points: week === 2 ? null : week * 10, place: week === 2 ? null : week, of: 50, bye: false })), lineups: [], ...o });
const game = (week, opponent) => ({ week, opponent, home: true, us: 7, them: 3, final: true });
test('game log: a week he missed between two NFL teams names neither; between the same team it names that one', () => {
  const games = { byTeam: { NE: [game(1, 'KC'), game(2, 'BUF')], SEA: [game(2, 'SF'), game(3, 'LAR')] } }, weeks = (a, b) => ({ weeks: [{ week: 1, box: { team: a } }, { week: 3, box: { team: b } }] });
  assert.equal(logRows(player(), weeks('NE', 'SEA'), games)[1].game, null); assert.equal(logRows(player(), weeks('SEA', 'SEA'), games)[1].game.opponent, 'SF');
  const moved = { byTeam: { NE: [game(1, 'KC')], SEA: [game(2, 'SF'), game(3, 'LAR')] } }, second = (a, b, bye, at = moved) => logRows(player({ finishes: [1, 2, 3].map((week) => ({ week, points: week === 2 ? null : 9, place: null, of: 50, bye: week === 2 && bye })) }), weeks(a, b), at)[1];
  assert.deepEqual([second('NE', 'NE', false).bye, second('SEA', 'SEA', true).bye, second('NE', 'SEA', false).bye, second('NE', 'SEA', true).bye], [true, false, false, false], 'the bye is his team’s of that week, and unknown between two teams'); assert.equal(second('NE', 'NE', true, null).bye, true, 'with no schedule, the listed bye');
  assert.deepEqual(sumWeeks(logRows(player(), null, null)), { games: 2, total: 40, average: 20, top: 2, best: 30, lowest: 10, median: 20 }); assert.equal(sumWeeks([]), null);
});
test('a game that has kicked off isn’t the next one, even while its week is still being played', () => {
  const at = (week, kickoff) => ({ ...game(week, 'KC'), kickoff }), games = { byTeam: { SEA: [at(16, 1000), at(17, 2000)] } }, weeks = (now) => nextGames(player(), games, null, 15, now).map((g) => g.game.week);
  assert.deepEqual(weeks(999_000), [16, 17]); assert.deepEqual(weeks(1000_000), [17]); assert.deepEqual(weeks(null), [16, 17]); games.byTeam.SEA[0].kickoff = null; assert.deepEqual(weeks(5000_000), [16], 'a game with no time read yet stays');
});
test('every part of the player page that says what is next knows the time: a game already played isn’t next in one card and gone from another', () => {
  for (const f of ['sections', 'profile']) {
    const calls = readFileSync(new URL(`../src/components/player/${f}.js`, import.meta.url), 'utf8').match(/= nextGames\(.*?index\.through[^)]*\)?\)/g); assert.ok(calls?.length, f);
    for (const c of calls) assert.match(c, /index\.through, leagueNow\(\)\)$/, `${f}: ${c}`);
  }
});
test('no answer is never a number: next games without a schedule, points allowed that can’t be read, a player with no details', () => {
  assert.deepEqual(nextGames(player(), null, null, 3), []); assert.equal(pointsAllowed({}), null); assert.equal(signature('WR', {}), null);
  const b = bioOf({ id: '1' }, Date.UTC(2026, 11, 24)); for (const k of ['number', 'age', 'height', 'weight', 'college', 'draft', 'espnId']) assert.equal(b[k], null, k);
});
