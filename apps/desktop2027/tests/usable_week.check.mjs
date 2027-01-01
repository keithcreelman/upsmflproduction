// The first week a pickup could really play in. The dates are the 2026 season's own: Week 16 is played December 24 to 28, Week 17 December 31 to January 4, and the
// next blind-bid run is Thursday, December 31, at 9 AM ET (league_context_v1.md §A4, §A5 and §B).
import test from 'node:test';
import assert from 'node:assert/strict';
import { againstTeam, arrival, usableWeek, usableWeeks } from '../src/data/usable_week.js';

const at = (iso) => Date.parse(iso) / 1000, MON = at('2026-12-28T21:00:00Z'), RUN = at('2026-12-31T14:00:00Z'), CLOSES = at('2027-01-05T02:00:00Z'), index = { through: 15, season: 2026 };
const game = (week, kickoff, final = false) => ({ week, kickoff: kickoff && at(kickoff), final, opponent: 'ZZZ', home: true });
// NYG plays Monday night; KC played Sunday; CIN has the Thursday game after the run; EARLY's game that Thursday begins before it; DONE has no game left
const games = { byTeam: { NYG: [game(16, '2026-12-29T01:15:00Z'), game(17, '2027-01-03T18:00:00Z')], KC: [game(16, '2026-12-27T21:25:00Z', true), game(17, '2027-01-03T21:25:00Z')], CIN: [game(16, '2026-12-27T18:00:00Z', true), game(17, '2027-01-01T01:15:00Z')], EARLY: [game(17, '2026-12-31T13:30:00Z')], DONE: [game(16, '2026-12-27T18:00:00Z', true)] } };
const P = (id, team, more = {}) => ({ id, team, pos: 'RB', moves: [], franchiseId: null, ...more }), base = { now: MON, run: RUN, closes: CLOSES, adds: null }, week = (p, more = {}) => usableWeek(p, { index, games, ...base, ...more }), league = (players, nextRunAt = RUN) => ({ state: 'ready', data: { players, nextRunAt } });

test('on a Monday of Week 16 a player who has to be bid on first plays in Week 17', () => {
  assert.deepEqual(week(P('1', 'KC')), { week: 17, by: 'run', at: RUN, sure: true }); assert.equal(week(P('2', 'NYG')).week, 17, 'his Monday game comes before the run'); assert.equal(week(P('3', 'CIN')).week, 17, 'Thursday night is after Thursday’s 9 AM run');
  assert.equal(week(P('4', 'EARLY')), null, 'a game that begins before the run is no use'); assert.equal(week(P('5', 'DONE')), null); assert.equal(week(P('6', null)), null, 'no NFL team, no game');
});
test('a first-come add counts only on the league’s own word, and only until his kickoff', () => {
  const says = league({ 2: 'add', 1: 'add', 7: 'locked' }); assert.deepEqual(week(P('2', 'NYG'), { adds: says }), { week: 16, by: 'add', at: MON, sure: true }); assert.equal(week(P('1', 'KC'), { adds: says }).week, 17, 'his Week 16 game is over'); assert.equal(week(P('7', 'NYG'), { adds: says }).week, 17, 'locked means the next run');
  assert.equal(week(P('2', 'NYG'), { adds: { state: 'loading' } }).week, 17, 'no answer yet is not a yes'); assert.equal(week(P('2', 'NYG'), { adds: says, now: at('2026-12-29T01:20:00Z') }).week, 17, 'after kickoff it is too late');
});
test('a player just let go waits for the first run he can be claimed in, and no run means no week', () => {
  const late = P('8', 'CIN', { moves: [{ side: 'removed', kind: 'freeAgent', at: at('2026-12-30T20:00:00Z'), franchiseId: '0001' }] }), now = at('2026-12-30T21:00:00Z'); assert.equal(arrival(late, { ...base, now }).at, at('2027-01-01T14:00:00Z'), 'Friday’s run, not Thursday’s'); assert.equal(week(late, { now }), null, 'Cincinnati has played by then');
  assert.equal(arrival(P('1', 'KC'), { ...base, run: null }), null); assert.equal(week(P('1', 'KC'), { run: null }), null); assert.equal(arrival(P('1', 'KC'), { ...base, closes: RUN - 1 }), null, 'bidding has closed');
});
test('an unknown kickoff is said, and an unknown schedule names no week', () => {
  const plain = { byTeam: { KC: [game(16, null, true), game(17, null)] } }; assert.deepEqual([usableWeek(P('1', 'KC'), { index, games: plain, ...base })].map((x) => [x.week, x.sure]), [[17, false]]); assert.equal(usableWeek(P('1', 'KC'), { index, games: null, ...base }), null); assert.equal(usableWeek(P('1', 'KC'), { index: { through: 17, season: 2026 }, games, ...base }), null, 'the season is over');
});
test('the list opens on the soonest week anybody could play in', () => {
  const says = league({ 2: 'add' }), found = [P('1', 'KC'), P('2', 'NYG'), P('3', 'CIN'), P('5', 'DONE')].map((p) => week(p, { adds: says })); assert.deepEqual(usableWeeks(found), [{ week: 16, players: 1, adds: 1 }, { week: 17, players: 2, adds: 0 }]); assert.deepEqual(usableWeeks([null]), []);
});
test('against one roster: its active players with a projection for that week, and no projection is not zero', () => {
  const pts = { 1: 6, 2: 5, 3: 6, 4: 7, 5: null, 6: 1, 7: 1, 8: 1, 9: 2 }, on = (id, more = {}) => P(id, 'KC', { franchiseId: '0008', rosterStatus: 'ROSTER', ...more }), him = P('1', 'KC'), list = [him, on('2'), on('3'), on('4'), on('5'), on('6', { rosterStatus: 'TAXI_SQUAD' }), on('7', { pos: 'WR' }), on('8', { franchiseId: '0001' }), on('9')], ask = (open) => againstTeam(him, { players: list }, '0008', { points: (id) => pts[id] ?? null, open });
  const x = ask(); assert.deepEqual([x.above, x.of, x.best.player.id, x.best.by], [2, 4, '2', 1]); const y = ask((p) => p.id !== '2'); assert.deepEqual([y.above, y.of, y.best.player.id], [1, 3, '9'], 'a spot that has locked is left out'); assert.equal(againstTeam(P('5', 'KC'), { players: list }, '0008', { points: (id) => pts[id] ?? null }), null);
});
