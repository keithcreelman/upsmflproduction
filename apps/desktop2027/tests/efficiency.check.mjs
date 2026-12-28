// Efficiency, the weeks side by side, projections and when they were read, and what counts as a starter's week. Expected answers are worked out by hand from made-up
// plays, or are the league server's own totals for four players (December 27, 2026), which its code adds up apart from the copy saved here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { APP } from './lib/files.mjs';
import { readPinnedProjection } from '../scripts/lib/hosted_snapshot.mjs';
import { readStatistics } from '../scripts/lib/statistics_snapshot.mjs';
import { onPage } from './lib/planner_page.mjs';
import { FIGURES, LEAST, SHOWS, efficiencySums, figureOf, middleOf } from '../src/data/efficiency.js';
import { startersAWeek, starterWeeks } from '../src/data/starter_level.js';
import { playerIndex } from '../src/data/player_index.js';
import { officeTeam } from '../src/data/cap_team.js';
import { openDesk } from '../src/components/front_office/desk.js';
import { doesKeys, hasPlays } from '../src/components/front_office/performance_view.js';
import { weekFacts, runWeeks, runAverage } from '../src/components/front_office/matchup_view.js';
import { EXTRA, PLAYS, PRESETS } from '../src/components/front_office/roster_presets.js';

const S = readPinnedProjection(APP), index = playerIndex(S), real = readStatistics(APP), posOf = (id) => index.byId.get(id)?.pos, near = (a, b, by = 1e-9, why = '') => assert.ok(Math.abs(a - b) <= by, `${why} ${a} is not ${b}`);
// A quarterback, a running back and a receiver over three weeks
const pos = { 1: 'QB', 2: 'RB', 3: 'WR' }, made = { efficiency: { season: 2026, through: 3, fields: { QB: ['dropbacks', 'dropback_epa', 'rated_throws', 'over_expected'], RB: ['runs', 'good_runs'], WR: ['looks', 'look_epa'] }, players: [[1, [[1, 60, 9, 50, 100], [2, 40, -4, 50, -50], [3, 500, 500, 500, 500]]], [2, [[1, 99, 50]]], [3, [[1, 25, 5], [2, 25, -10]]]] } };

test('sums stop at the last week asked for, and a copy without those weeks has none', () => {
  const s = efficiencySums(made, 2026, 1, 2, (id) => pos[id]); assert.deepEqual(s.get('1'), { dropbacks: 100, dropback_epa: 5, rated_throws: 100, over_expected: 50 }); assert.deepEqual(s.get('3'), { looks: 50, look_epa: -5 });
  assert.equal(efficiencySums(made, 2026, 1, 4, () => 'QB'), null, 'Week 4 isn’t in it'); assert.equal(efficiencySums(made, 2025, 1, 2, () => 'QB'), null, 'one season is never read as another'); assert.equal(efficiencySums({}, 2026, 1, 2, () => 'QB'), null); assert.equal(efficiencySums(null, 2026, 1, 2, () => 'QB'), null);
});
test('each figure, by hand: what it is divided by, and how many plays that was', () => {
  const s = efficiencySums(made, 2026, 1, 2, (id) => pos[id]), qb = { pass_att: 90, rush_att: 12 }, rb = { rush_att: 120, rush_yds: 540, targets: 30 }, wr = { targets: 50, receptions: 33, team_targets: 200 };
  assert.deepEqual(figureOf('qepa', 'QB', s.get('1'), qb), { value: 0.05, count: 100, enough: true }); assert.deepEqual(figureOf('qcpoe', 'QB', s.get('1'), qb), { value: 0.5, count: 100, enough: true }); assert.deepEqual(figureOf('qatt', 'QB', s.get('1'), qb), { value: 90, count: null, enough: true });
  assert.deepEqual(figureOf('rypc', 'RB', s.get('2'), rb), { value: 4.5, count: 120, enough: true }); assert.deepEqual(figureOf('cepa', 'WR', s.get('3'), wr), { value: -0.1, count: 50, enough: true }); assert.equal(figureOf('cshr', 'WR', s.get('3'), wr).value, 25); assert.equal(figureOf('ccat', 'WR', s.get('3'), wr).value, 66);
});
test('too few plays: no value to show or to sort by, only the count; one more play and there is one', () => {
  assert.deepEqual(figureOf('rsucc', 'RB', { runs: 99, good_runs: 50 }, { rush_att: 99 }), { value: null, count: 99, enough: false }); near(figureOf('rsucc', 'RB', { runs: 100, good_runs: 50 }, {}).value, 50); assert.deepEqual([LEAST.QB, LEAST.RB, LEAST.WR, LEAST.TE], [100, 100, 50, 50]);
  assert.equal(figureOf('rsucc', 'RB', undefined, { rush_att: 200 }), null, 'no plays on record isn’t a zero'); assert.equal(figureOf('qepa', 'RB', { dropbacks: 200, dropback_epa: 1 }, {}), null, 'another position’s figure'); assert.equal(figureOf('ctgt', 'WR', {}, {}), null); assert.equal(figureOf('ctgt', 'WR', {}, undefined), null);
  const boxes = new Map([['a', { totals: {} }], ['b', { totals: {} }], ['c', { totals: {} }], ['d', { totals: {} }]]), sums = new Map([['a', { looks: 50, look_epa: 5 }], ['b', { looks: 50, look_epa: 10 }], ['c', { looks: 50, look_epa: 20 }], ['d', { looks: 3, look_epa: 30 }]]); assert.deepEqual(middleOf('cepa', 'WR', sums, boxes, () => 'WR'), { value: 0.2, players: 3 }, 'three plays at ten points each don’t move the middle');
});
test('the saved plays add up to the league server’s own totals, Weeks 1–15', () => {
  const s = efficiencySums(real, 2026, 1, 15, posOf), at = (id) => s.get(id);
  near(at('10700').over_expected / at('10700').rated_throws, 1, 0.051); assert.equal(at('16161').runs, 258); near(100 * at('16161').good_runs / 258, 42.6, 0.051); assert.equal(at('16211').looks, 93); near(at('16211').look_epa / 93, 0.21, 0.00051); assert.equal(at('16212').looks, 69); near(at('16212').look_epa / 69, 0.119, 0.00051);
  assert.equal(real.efficiency.season, 2026); assert.deepEqual(Object.keys(real.efficiency).sort(), ['fields', 'players', 'season', 'through'], 'one season, and no way to add another in');
});
test('efficiency is for its own position, is there to add, and is in no view’s usual columns', () => {
  assert.deepEqual(doesKeys('QB', 'plays'), SHOWS.QB); assert.deepEqual(doesKeys('all', 'plays'), ['ef']); assert.deepEqual(doesKeys('LB', 'plays'), doesKeys('LB')); assert.deepEqual([hasPlays('TE'), hasPlays('DB'), hasPlays('PK'), hasPlays('all')], [true, false, false, true]);
  assert.deepEqual(PLAYS.slice(1).sort(), Object.keys(FIGURES).sort()); for (const k of PLAYS) { assert.ok(EXTRA.includes(k)); for (const [n, p] of Object.entries(PRESETS)) assert.ok(!p.columns.some(([c]) => c === k), `${n} has ${k}`); }
});
test('starters a week are counted from the lineups, and a week counts when he is among that many', () => {
  const by = {}; for (const p of index.players) for (let w = 0; w < 14; w++) if (p.lineups?.[w]?.started) by[p.pos] = (by[p.pos] ?? 0) + 1; const got = startersAWeek(index); for (const k of Object.keys(got)) assert.equal(got[k], Math.round(by[k] / 14), k); assert.equal(got.PK, 12); assert.equal(got.PN, 12); assert.ok(got.WR > 2.5 * 12, `${got.WR} receivers start`);
  const p = { pos: 'WR', finishes: [{ week: 1, place: got.WR, points: 9 }, { week: 2, place: got.WR + 1, points: 8 }, { week: 3, place: 1, points: 40 }, { week: 4, place: null, points: null }, { week: 15, place: 1, points: 50 }] }; assert.deepEqual(starterWeeks(p, index), { top: 2, games: 3, line: got.WR }, 'a week with no score isn’t a game, and Week 15 is the playoffs');
  assert.equal(starterWeeks({ pos: 'WR', finishes: [] }, index), null); assert.equal(startersAWeek({ regularThrough: 14, players: index.players.slice(0, 20) }), null, 'half the lineups is no count at all');
});
test('weeks side by side: six at most, none past Week 17, and a plain average that leaves out byes', () => {
  assert.deepEqual(runWeeks({ week: 9 }), [9, 10, 11, 12, 13, 14]); assert.deepEqual(runWeeks({ week: 16 }), [16, 17]); assert.deepEqual(runWeeks({ week: null }), []);
  const lines = [{ week: 15, game: { opponent: 'AAA' }, allows: { rank: 9, perGame: 99 } }, { week: 16, game: { opponent: 'BBB' }, allows: { rank: 9, perGame: 99 } }, { week: 17, bye: true }], f = (past) => ({ week: 15, past, of: () => lines, allowed: { teams: { AAA: { WR: { rank: 1, perGame: 20 } }, BBB: { WR: { rank: 5, perGame: 11 } } } } });
  assert.deepEqual(runAverage(f(true), { pos: 'WR' }), { value: 15.5, games: 2 }, 'an older week uses what was known then'); assert.deepEqual(runAverage(f(false), { pos: 'WR' }), { value: 99, games: 2 }); assert.equal(runAverage({ ...f(true), of: () => [] }, { pos: 'WR' }), null);
});
test('a finished week’s projection is archived, unless one was kept with proof it was read before his kickoff', () => {
  onPage(() => {
    const team = officeTeam(S, '0008'), r = team.rows.find((x) => x.player?.team), of = (kept) => weekFacts(openDesk({ ...S, pregameProjections: kept }, team), () => {}, 8), row = (readAt) => [{ week: 8, rows: [{ playerId: r.id, points: 7.5, readAt, kickoff: 1000 }] }];
    assert.equal(of(undefined).readWhen(r), 'archived'); assert.equal(of(row(999)).readWhen(r), 'pregame'); assert.equal(of(row(999)).projected(r), 7.5); assert.equal(of(row(1000)).readWhen(r), 'archived', 'read at kickoff isn’t before it');
  });
});
