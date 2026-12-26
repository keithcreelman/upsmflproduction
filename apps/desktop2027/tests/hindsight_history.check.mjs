// Best lineups of finished weeks against MFL's own, for every UPS team week the saved results hold, 2010 to 2026. Kept for good: see the note above DIFFERENT before changing a number here.
// The data is tests/fixtures/hindsight_history.txt, built from files already public in this repository by scripts/build_hindsight_history.py.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { hindsight, rulesFor } from '../src/live/lineup_rules.js';
import { TEXT, teamWeeks, settingsOf, legal, bestByMix, canReach, mflWay, group } from './lib/hindsight_history.mjs';

const DATA = '9d07c050bf591382d933cb4b14836427e1e31198a76f541d4f4d91bcc63ecd59';
const WEEKS = teamWeeks(), key = (d) => `${d.season} ${d.week} ${d.team}`, same = (a, b) => Math.abs(a - b) < 0.05, points = (list) => list.reduce((n, p) => n + Math.round((p.points ?? 0) * 10), 0) / 10;
const run = (d, over = {}) => hindsight({ season: d.season, week: d.week, final: true, source: 'weekly_results', roster: d.players.map(({ id, pos, bye, points: v, starter }) => ({ id, pos, bye, points: v, starter })), mflBest: d.mfl, ...over });
const RESULTS = WEEKS.map((d) => ({ d, r: run(d) })), BY = new Map(RESULTS.map((x) => [key(x.d), x]));

// season: [last week, team weeks that should exist, no game that week and so not in the saved results, saved results missing, turned away, checked, the same as MFL, different]
const LEDGER = {
  2010: [16, 192, 16, 0, 23, 153, 152, 1], 2011: [16, 192, 8, 0, 0, 184, 183, 1], 2012: [16, 192, 12, 20, 0, 160, 159, 1], 2013: [16, 192, 8, 0, 0, 184, 184, 0], 2014: [16, 192, 8, 0, 0, 184, 183, 1], 2015: [16, 192, 8, 0, 0, 184, 182, 2],
  2016: [16, 192, 8, 0, 0, 184, 182, 2], 2017: [16, 192, 8, 0, 0, 184, 181, 3], 2018: [16, 192, 8, 0, 0, 184, 181, 3], 2019: [16, 192, 0, 0, 0, 192, 191, 1], 2020: [16, 192, 8, 0, 0, 184, 179, 5], 2021: [17, 204, 8, 0, 0, 196, 195, 1],
  2022: [17, 204, 8, 0, 0, 196, 192, 4], 2023: [17, 204, 8, 0, 0, 196, 194, 2], 2024: [17, 204, 8, 0, 0, 196, 194, 2], 2025: [17, 204, 0, 0, 0, 204, 202, 2], 2026: [15, 180, 0, 0, 0, 180, 176, 4],
};
/*
 * The weeks where the best lineup here and MFL's best-lineup points differ, each with its cause. MFL is wrong in all of them.
 * DON'T make the optimizer agree with MFL to clear a row. Each row's proof is tested below: the lineup here is legal and nobody in it was off that week, and MFL's points follow from its mistake.
 *   later_team        MFL left out a player who played and scored, because the NFL team he joined LATER had its bye that week.
 *   later_team_short  The same, and that left MFL a position short, so it filled the spot with a player the league's rules don't allow there.
 *   short             Nobody on the roster could fill a position that week. MFL filled the spot with a player from another position, which the rules don't allow.
 * [season, week, team, points here, MFL's points, cause, the players MFL wrongly left out]
 */
const DIFFERENT = [
  [2010, 9, '0010', 170.3, 164.4, 'later_team_short', ['6887']], [2011, 5, '0006', 206.5, 214.2, 'short', []], [2012, 6, '0010', 156.6, 156.1, 'later_team', ['7417']], [2014, 4, '0002', 196.6, 199.7, 'later_team_short', ['10782']], [2015, 4, '0003', 159, 168.5, 'short', []], [2015, 9, '0003', 193.2, 213, 'short', []],
  [2016, 4, '0008', 169.8, 159, 'later_team', ['11179']], [2016, 10, '0005', 162.5, 171.9, 'short', []], [2017, 5, '0003', 233.8, 212.8, 'later_team', ['7813']], [2017, 6, '0003', 181.9, 167.6, 'later_team', ['11673']], [2017, 8, '0010', 140.6, 144.1, 'later_team_short', ['11487']],
  [2018, 4, '0011', 223.7, 220.3, 'later_team_short', ['11740']], [2018, 7, '0009', 228.8, 227.6, 'later_team', ['11895']], [2018, 9, '0010', 230.6, 237.1, 'later_team_short', ['11350']], [2019, 4, '0004', 244.8, 236.2, 'later_team', ['9918']], [2020, 4, '0010', 262.5, 276.4, 'later_team_short', ['15024']],
  [2020, 5, '0012', 189.9, 191.4, 'short', []], [2020, 6, '0002', 218.3, 217.8, 'later_team_short', ['9825']], [2020, 7, '0007', 216.9, 215.5, 'later_team', ['11801']], [2020, 9, '0005', 222.6, 222, 'later_team', ['12634']], [2021, 6, '0012', 209, 203.6, 'later_team', ['10276']],
  [2022, 7, '0007', 166.3, 148.6, 'later_team', ['13622', '14138']], [2022, 8, '0001', 263, 256.5, 'later_team', ['12151']], [2022, 10, '0010', 200, 199.3, 'later_team', ['11670']], [2022, 11, '0012', 151.9, 156, 'later_team_short', ['14184']], [2023, 7, '0003', 230.8, 241.7, 'later_team_short', ['14950']],
  [2023, 7, '0004', 232.7, 225.7, 'later_team', ['9861']], [2024, 6, '0006', 203.6, 197.1, 'later_team_short', ['14472']], [2024, 6, '0010', 247.3, 244.2, 'later_team', ['14059']], [2025, 7, '0010', 209.5, 206.5, 'later_team_short', ['13980']], [2025, 8, '0010', 226, 218.1, 'later_team', ['16080']],
  [2026, 6, '0011', 216.7, 201.7, 'later_team', ['10700']], [2026, 7, '0011', 217.5, 203.7, 'later_team', ['13737']], [2026, 8, '0005', 270.2, 268.5, 'later_team', ['11222']], [2026, 14, '0011', 220.7, 231.5, 'short', []],
];
// The weeks where this app was wrong and MFL right, fixed on December 24, 2026: it started a player on his bye, at no points, over one who scored below zero. [season, week, team, right, was, the player on a bye]
const FIXED = [[2011, 5, '0012', 154.3, 155.2, '9064'], [2012, 5, '0005', 154.3, 163.8, '6929'], [2012, 6, '0002', 123.5, 124.1, '10273'], [2013, 10, '0007', 201, 201.3, '7813'], [2014, 10, '0012', 117.8, 121, '5848'],
  [2015, 7, '0001', 161.8, 162.1, '11193'], [2016, 5, '0010', 143.6, 144.2, '10703'], [2017, 1, '0006', 196, 201.6, '12140'], [2018, 10, '0005', 149.4, 149.9, '10700'], [2019, 12, '0002', 125.7, 126.7, '7394']];
// MIXED is turned away: more starters are recorded than there were spots. BROKEN has the right number in positions the limits don't allow, so it is answered and the page says so. 2010: the saved lists of Weeks 1 to 6 have the same team's Week 16 list mixed in.
const MIXED = [1, 2, 3, 4, 5, 6].flatMap((w) => ['0003', '0004', '0008', '0012'].map((f) => `2010 ${w} ${f}`)).filter((k) => k !== '2010 6 0004');
const BROKEN = ['2011 5 0006', '2011 11 0007', '2018 6 0011', '2018 7 0005', '2018 15 0011', '2019 8 0011', '2019 15 0011', '2020 5 0011', '2026 14 0011'];

test('the saved data is the data these numbers were made from', () => {
  assert.equal(createHash('sha256').update(TEXT).digest('hex'), DATA, 'the history file changed: rebuild it with scripts/build_hindsight_history.py and explain every number that moves');
  assert.equal(new Set(WEEKS.map(key)).size, WEEKS.length); assert.doesNotMatch(TEXT.split('\n').slice(3).join(''), /[a-ce-km-rt-z]{3}/, 'ids and numbers only: no names');
});
test('every season is here, and every team week is accounted for', () => {
  assert.deepEqual([...new Set(WEEKS.map((d) => d.season))], Object.keys(LEDGER).map(Number)); const sum = [0, 0, 0, 0, 0, 0, 0];
  for (const [season, [last, should, noGame, missing, away, checked, matched, differ]] of Object.entries(LEDGER)) {
    const mine = RESULTS.filter((x) => x.d.season === Number(season)), ok = mine.filter((x) => x.r.ok);
    assert.equal(should, 12 * last, season); assert.equal(should - noGame - missing, mine.length, `${season}: team weeks in the file`); assert.equal(mine.length - away, checked, season); assert.equal(matched + differ, checked, season);
    assert.deepEqual([mine.length - ok.length, ok.length, ok.filter((x) => x.r.agrees).length, ok.filter((x) => !x.r.agrees).length], [away, checked, matched, differ], season); assert.equal(Math.max(...mine.map((x) => x.d.week)), last, season);
    [should, noGame, missing, away, checked, matched, differ].forEach((v, i) => { sum[i] += v; });
  }
  assert.deepEqual(sum, [3312, 124, 20, 23, 3145, 3110, 35]); assert.equal(sum[0] - sum[1] - sum[2] - sum[3], sum[4]);
  // Weeks 13 and 14 of 2012 have no saved lists at all. Every other gap is a playoff week, for teams with no game.
  const gaps = Object.entries(LEDGER).flatMap(([s, [last]]) => Array.from({ length: last }, (_, i) => [Number(s), i + 1, 12 - WEEKS.filter((d) => d.season === Number(s) && d.week === i + 1).length])).filter((x) => x[2]);
  assert.deepEqual(gaps.filter((x) => x[2] === 12), [[2012, 13, 12], [2012, 14, 12]]); assert.ok(gaps.every(([, w, n]) => w >= 14 || n === 12)); assert.ok(gaps.every((x) => x[2] === 4 || x[2] === 8 || x[2] === 12));
});
test('the team weeks turned away are these, for these reasons', () => {
  assert.deepEqual(RESULTS.filter((x) => !x.r.ok).map((x) => key(x.d)).sort(), [...MIXED].sort()); assert.deepEqual([...new Set(RESULTS.filter((x) => !x.r.ok).map((x) => x.r.code))], ['record_mismatch']); assert.equal(MIXED.length, 23);
  for (const k of MIXED) { const { d } = BY.get(k), late = new Set(BY.get(`2010 16 ${d.team}`).d.players.map((p) => p.id)), here = new Set(d.players.map((p) => p.id)); assert.ok([...late].every((id) => here.has(id)), `${k}: the whole Week 16 list is in it`); assert.ok(d.players.length > 17, 'more than a 2010 roster held'); }
  for (const k of [...MIXED, ...BROKEN]) { const { d } = BY.get(k); assert.equal(legal(d.season, d.players.filter((p) => p.starter).map((p) => p.pos)), false, k); }
  for (const k of BROKEN) { const { r } = BY.get(k); assert.equal(r.actual.allowed, false, k); assert.ok(legal(BY.get(k).d.season, r.best.starters.map((id) => BY.get(k).d.players.find((p) => p.id === id).pos)), k); assert.ok(r.left === null ? r.actual.total > r.best.total : r.left >= 0, k); }
  for (const x of RESULTS) if (x.r.ok && !BROKEN.includes(key(x.d))) assert.ok(x.r.actual.allowed && legal(x.d.season, x.d.players.filter((p) => p.starter).map((p) => p.pos)), key(x.d));
  // MFL's saved team score is a tenth off the sum of its players in these, so a caller who passes it is told so. The best lineup doesn't depend on it.
  const tenth = RESULTS.filter((x) => x.r.ok && !same(points(x.d.players.filter((p) => p.starter)), x.d.total)); assert.deepEqual(tenth.map((x) => key(x.d)), ['2016 3 0001', '2016 4 0001', '2018 1 0008', '2018 2 0008', '2018 2 0009', '2018 4 0009', '2018 5 0009', '2018 6 0009', '2019 8 0005', '2019 9 0005', '2021 11 0008', '2021 12 0008', '2021 13 0003', '2021 14 0003', '2024 12 0003', '2024 13 0003']);
  for (const x of tenth) { assert.equal(Math.round(Math.abs(points(x.d.players.filter((p) => p.starter)) - x.d.total) * 10), 1); assert.equal(x.r.agrees, true); assert.equal(run(x.d, { recordedTotal: x.d.total }).code, 'record_mismatch'); }
});
test('the best lineup of all 3,145 team weeks is the best legal one, found a second way', () => {
  for (const { d, r } of RESULTS) {
    if (!r.ok) continue; const could = d.players.filter((p) => !(p.points === null && p.bye === d.week)), want = bestByMix(d.season, could), on = r.best.starters.map((id) => could.find((p) => p.id === id));
    assert.equal(r.best.total, want.total, key(d)); assert.ok(on.every(Boolean), `${key(d)}: nobody on a bye starts`); assert.equal(on.length, bestByMix(d.season, could.filter((p) => p.points !== null || p.bye !== null)).filled, `${key(d)}: a spot is left open rather than given to someone who may have been off`); assert.ok(legal(d.season, on.map((p) => p.pos)), key(d)); assert.ok(!r.actual.allowed || r.best.total >= r.actual.total, key(d));
    assert.equal(rulesFor(d.season).slots.length, settingsOf(d.season).spots);
  }
});
test('the weeks that differ from MFL are these 35, by these points, and MFL is the one that is wrong', () => {
  assert.deepEqual(RESULTS.filter((x) => x.r.ok && !x.r.agrees).map(({ d, r }) => [d.season, d.week, d.team, r.best.total, d.mfl]), DIFFERENT.map((x) => x.slice(0, 5)));
  const count = {}; for (const [season, week, team, ours, mfl, cause, out] of DIFFERENT) {
    count[cause] = (count[cause] ?? 0) + 1; const { d, r } = BY.get(`${season} ${week} ${team}`), where = key(d), picks = d.players.filter((p) => p.mflPick), spots = settingsOf(season).spots;
    assert.ok(canReach(season, d.players, ours, r.best.starters.length), where); assert.ok(same(points(picks), mfl), where);
    // MFL's own lineup is legal only when it lost nothing but a player; its points are never better than ours in a legal lineup.
    assert.equal(legal(season, picks.map((p) => p.pos)), cause === 'later_team', where); if (mfl > ours) for (let n = 0; n <= spots; n++) assert.equal(canReach(season, d.players.filter((p) => !(p.points === null && p.bye === week)), mfl, n), false, where);
    for (const id of out) { const p = d.players.find((x) => x.id === id); assert.ok(p.points !== null, `${where}: ${id} has a score, so he played`); assert.ok(!p.mflPick && r.best.starters.includes(id), where); if (season < 2026) assert.equal(p.bye, week, `${where}: MFL lists him with a team that was off`); }
    if (cause === 'short') { assert.ok(r.best.starters.length < spots, where); assert.equal(picks.length, spots); }
    if (season < 2026) assert.ok(same(mflWay(season, week, d.players), mfl), `${where}: MFL's mistake gives exactly its points`);
  }
  assert.deepEqual(count, { later_team_short: 11, later_team: 18, short: 6 });
});
test('that mistake is what MFL does in every season, not a story made up for the odd weeks', () => {
  // MFL's points from its own way of doing it: all 2,965 team weeks of 2010 to 2025 but one, where MFL left the punter's spot empty (and agrees with the points here).
  const off = RESULTS.filter(({ d, r }) => r.ok && d.season < 2026 && !same(mflWay(d.season, d.week, d.players), d.mfl)).map((x) => key(x.d)); assert.deepEqual(off, ['2023 4 0003']); assert.equal(BY.get(off[0]).r.agrees, true);
  // 2026: MFL first published the same points as here, and lowered them after the player changed NFL teams. From data/mfl-snapshots/2026-11-03 and 2026-11-11.
  for (const [k, first, now] of [['2026 6 0011', 216.7, 201.7], ['2026 7 0011', 217.5, 203.7], ['2026 8 0005', 270.2, 268.5]]) { assert.equal(BY.get(k).r.best.total, first); assert.equal(BY.get(k).d.mfl, now); }
});
test('a player on his bye never starts, even when the only other one scored below zero', () => {
  for (const [season, week, team, right, was, id] of FIXED) { const { d, r } = BY.get(`${season} ${week} ${team}`), p = d.players.find((x) => x.id === id); assert.deepEqual([p.points, p.bye], [null, week]); assert.ok(right < was); assert.deepEqual([r.best.total, d.mfl, r.agrees], [right, right, true], key(d)); assert.ok(!r.best.starters.includes(id)); }
  // Owners don't do it either: one recorded starter on a bye in all the weeks checked, after a game was moved that week.
  assert.deepEqual(RESULTS.filter((x) => x.r.ok).flatMap(({ d }) => d.players.filter((p) => p.starter && p.points === null && p.bye === d.week).map((p) => `${key(d)} ${p.id}`)), ['2020 5 0012 12767']);
  const roster = WEEKS.find((d) => key(d) === '2017 1 0006').players.map(({ id, pos, bye, points: v, starter }) => ({ id, pos, bye, points: v, starter })), at = (change) => hindsight({ season: 2017, week: 1, final: true, source: 'weekly_results', roster: roster.map((p) => (p.id === '12140' ? { ...p, ...change } : p)) });
  assert.equal(at({}).best.total, 196); assert.equal(at({ bye: 11 }).best.total, 201.6, 'not on a bye, and he didn’t play: a legal starter who adds nothing'); assert.equal(at({ bye: null }).code, 'bye_unknown'); assert.equal(at({ bye: null, points: 3 }).best.total, 204.6, 'he has a score, so he had a game');
});
test('a quietly changed week is caught: one score, one position or one lost week', () => {
  const d = WEEKS.find((x) => key(x) === '2019 1 0001'), top = d.players.filter((p) => p.mflPick)[0]; assert.equal(run(d).agrees, true); assert.equal(run({ ...d, players: d.players.map((p) => (p === top ? { ...p, points: p.points + 0.1 } : p)) }).agrees, false);
  assert.equal(teamWeeks(TEXT.replace(/^season\|2014$[\s\S]*?(?=^season\|2015$)/m, '')).some((x) => x.season === 2014), false); assert.ok(d.players.every((p) => ['QB', 'RB', 'WR', 'TE', 'PK', 'PN', 'DL', 'LB', 'DB'].includes(group(p.pos))));
});
