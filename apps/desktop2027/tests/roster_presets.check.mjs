// The roster's five views. Figures are worked out here by hand or straight from MFL's own rows, never by the page's code: two pages can share one mistake.
import test from 'node:test';
import assert from 'node:assert/strict';
import { APP } from './lib/files.mjs';
import { readPinnedProjection } from '../scripts/lib/hosted_snapshot.mjs';
import { onPage, drawn } from './lib/planner_page.mjs';
import { schedule, nextGame, allowedBefore, playedIn, formBefore } from '../src/data/matchups.js';
import { CATEGORIES, EVERY, PRESETS, VIEWS, RENAMED, WEEK_ONLY, NEXT_ONLY, RUN } from '../src/components/front_office/roster_presets.js';
import { doesKeys, quantile, usualRange } from '../src/components/front_office/performance_view.js';
import { CHANCES, PRODUCTION, STATS, ZONE } from '../src/data/football_stats.js';
import { NextSeasonSummary, depthOf } from '../src/components/front_office/next_season_view.js';
import { officeTeam, cutEffect } from '../src/data/cap_team.js';
import { openDesk } from '../src/components/front_office/desk.js';
import { playerIndex, indexForWeeks } from '../src/data/player_index.js';
import { XFP_KEYS } from '../src/data/expected_points.js';

const S = readPinnedProjection(APP), ME = '0008', team = officeTeam(S, ME), mine = S.contracts.rows.filter((r) => r.franchiseId === ME), near = (a, b, why) => assert.ok(Math.abs(a - b) < 1e-9, `${why ?? ''} ${a} is not ${b}`);
const POS = ['all', 'OFF', 'IDP', 'QB', 'RB', 'WR', 'TE', 'DL', 'LB', 'DB', 'PK', 'PN'];
const game = (week, opponent, more = {}) => ({ week, opponent, home: true, kickoff: 9e9, us: null, them: null, final: false, ...more });

test('five views in the approved order, each with its own first question, and no two alike', () => {
  assert.deepEqual([...VIEWS], ['Overview', 'Contracts & Cuts', 'Performance', 'Next Season', 'Matchups & Projections']);
  const names = Object.keys(PRESETS); assert.deepEqual(names.filter((n) => !VIEWS.includes(n)), ['Upcoming Schedule'], 'the coming weeks are the second half of Matchups & Projections, with columns of their own');
  const keys = (n) => PRESETS[n].columns.map(([k]) => k); assert.equal(new Set(names.map((n) => PRESETS[n].about)).size, 6);
  for (const n of names) { const p = PRESETS[n], grouped = p.groups(2026, 'Week 16', { regular: 'Weeks 1–14', latest: 'through Week 15', amounts: 'a game' }).flatMap((g) => g[3]); assert.equal(new Set(keys(n)).size, keys(n).length); for (const k of keys(n)) assert.ok(RUN.includes(k) || (k === '*' ? POS.every((pos) => ['game', 'plays', 'split', 'one'].every((how) => doesKeys(pos, how).every((x) => grouped.includes(x)))) : grouped.includes(k)), `${n}: ${k} has no heading`); assert.ok(!keys(n).includes('av'), 'the injury listing is beside the name'); for (const k of p.phone.compact) assert.ok(p.phone.full.includes(k)); for (const k of [p.phone.figure, ...p.phone.full]) assert.ok(keys(n).includes(k) || (n === 'Performance' && XFP_KEYS.includes(k)), `${n}: ${k}`); assert.ok(p.columns.some(([, gives]) => gives === 0)); }
  assert.ok(!keys('Performance').some((k) => /^y\d|cut|n\d|cnet|cend|win|type|len|aav|tcv|gtd|srk|eff/.test(k)), 'Performance has no contract in it'); assert.ok(!names.some((n) => keys(n).some((k) => k === 'cppg' || k === 'xpm')), 'expected points come in as one, with xFP');
  assert.ok(!keys('Contracts & Cuts').includes('aav'), 'AAV is there to add, and never stands in for the salary by year'); assert.ok(EVERY.includes('aav')); assert.ok(!keys('Matchups & Projections').some((k) => NEXT_ONLY.includes(k))); assert.ok(!keys('Overview').some((k) => WEEK_ONLY.includes(k)));
  for (const to of Object.values(RENAMED)) assert.ok(names.includes(to));
});
test('what each view may hold: no football in Contracts & Cuts, nothing one position owns in a mixed Performance, and one position’s own statistics when it is alone', () => {
  const keys = (n) => PRESETS[n].columns.map(([k]) => k), of = (name) => CATEGORIES.find(([n]) => n === name)[1], NFL = [...Object.keys(STATS), ...Object.keys(ZONE)], scored = [...of('Performance'), ...of('Opportunity and usage'), ...of('Position-specific statistics')];
  assert.deepEqual(keys('Contracts & Cuts').filter((k) => scored.includes(k)), []); assert.deepEqual(keys('Contracts & Cuts').filter((k) => !of('Contracts and salary').includes(k)), []);
  for (const k of ['type', 'y0', 'y1', 'cut', 'cnet']) assert.ok(keys('Contracts & Cuts').includes(k), k);
  assert.ok(keys('Overview').length <= 9, 'essentials'); for (const n of ['Overview', 'Next Season', 'Matchups & Projections']) assert.deepEqual(keys(n).filter((k) => k === '*' || NFL.includes(k)), [], n);
  // the same UPS measures at every position; '*' is where one position's own statistics go, and it is nothing when several are on show
  const shared = keys('Performance').filter((k) => k !== '*'); assert.ok(shared.every((k) => of('Performance').includes(k) || ['vol', 'volt'].includes(k)), 'UPS measures, and how much work he gets'); assert.ok(keys('Performance').includes('*')); assert.deepEqual([doesKeys('all'), doesKeys('OFF')], [[], []]);
  for (const pos of POS.slice(2)) { const own = doesKeys(pos); assert.deepEqual(own.filter((k) => k !== 't12'), [...PRODUCTION[pos]], pos); assert.equal(own.includes('t12'), pos === 'QB', pos); assert.ok(own.every((k) => !shared.includes(k)), pos); }
  assert.ok(keys('Matchups & Projections').indexOf('mu') < keys('Matchups & Projections').indexOf('adj'), 'the plain rank comes before the adjusted one'); const gives = new Map(PRESETS['Matchups & Projections'].columns); assert.equal(gives.get('mu'), 0); assert.ok(gives.get('adj') > 0, 'and the adjusted one gives way first');
});
test('the next game is the first one not begun: not a finished one, not one being played, and byes on the way are named', () => {
  const list = [game(15, 'AAA', { final: true, us: 3, them: 0 }), game(16, 'BBB', { kickoff: 100 }), game(17, 'CCC')], p = { id: '1', team: 'KC', pos: 'RB', bye: 5, finishes: [], lineups: [], later: [] }, index = { through: 15, season: 2026 }, at = (now, games = list, who = p) => nextGame(schedule(who, index, { games: { byTeam: { KC: games } }, now }));
  assert.deepEqual([at(99 * 1000).week, at(99 * 1000).game.opponent], [16, 'BBB'], 'before kickoff it is this week'); assert.equal(at(101 * 1000).week, 17, 'while his game is on, the next is next week'); assert.equal(at(101 * 1000, [list[0], game(16, 'BBB', { final: true, us: 1, them: 2 }), list[2]]).week, 17);
  assert.equal(at(101 * 1000, [list[0], list[1]]), null, 'nothing left'); const off = at(0, [list[0], list[2]], { ...p, bye: 16 }); assert.deepEqual([off.week, off.byes], [17, [16]]);
});
test('an older week is ranked from the weeks before it and nothing later', () => {
  // two positions, three teams, three weeks: [games, QB points, RB points]
  const book = { season: 2026, groups: ['QB', 'RB'], seasons: { 2026: { through: 3, allowed: { AAA: [[1, 30, 5], [1, 10, 5], [1, 99, 99]], BBB: [[1, 10, 20], [0, 0, 0], [1, 0, 0]], CCC: [[1, 25, 9], [1, 25, 11], [1, 0, 0]] } } } }, index = { season: 2026 }, r = allowedBefore(book, index, 3);
  assert.deepEqual([r.from, r.to], [1, 2]); assert.deepEqual(['AAA', 'BBB', 'CCC'].map((t) => [r.teams[t].QB.perGame, r.teams[t].QB.rank, r.teams[t].RB.perGame, r.teams[t].RB.rank]), [[20, 2, 5, 3], [10, 3, 20, 1], [25, 1, 10, 2]], 'Week 3’s 99 isn’t in it, and a bye isn’t a game');
  assert.equal(allowedBefore(book, index, 1), null, 'nothing comes before Week 1'); assert.equal(allowedBefore(book, index, 5), null, 'Week 4 isn’t here'); assert.equal(allowedBefore(null, index, 3), null); assert.equal(allowedBefore(book, { season: 2025 }, 3), null);
});
test('a zero and no result are different things', () => { const lines = { through: 10, weeks: [{ week: 3 }] }; assert.deepEqual([playedIn(lines, 3), playedIn(lines, 4), playedIn(lines, 11), playedIn(null, 3)], [true, false, null, null]); });
test('form before a week stops the week before, for every player on a team', () => {
  const index = playerIndex(S), before = indexForWeeks(index, 1, 7); let n = 0;
  for (const c of mine) { const p = index.byId.get(String(c.playerId)), raw = S.everyone.rows.find((r) => r.playerId === String(c.playerId)); if (!raw) continue; const got = formBefore(p, before, 8), seven = raw.weeks.slice(0, 7).filter((v) => v !== null); if (!seven.length) { assert.equal(got?.ppg ?? null, null); continue; } n++; near(got.ppg, seven.reduce((a, b) => a + b, 0) / seven.length, p.id); const four = seven.slice(-4); near(got.lastFour, four.reduce((a, b) => a + b, 0) / four.length, p.id); }
  assert.ok(n > 20);
});
test('usual range: the middle half of his games, by hand; too few games is no range', () => {
  assert.equal(quantile([4, 1, 3, 2, 5], 0.25), 2); near(quantile([1, 2, 3, 4], 0.25), 1.75); assert.equal(quantile([], 0.5), null);
  const p = (list) => ({ finishes: list.map((points, i) => ({ week: i + 1, points })) }); assert.deepEqual(usualRange(p([10, 0, 20, 30, null, 40, 50, 60, 999]), { regularThrough: 8 }), { from: 15, to: 45, middle: 30, spread: 1, games: 7 }); assert.equal(usualRange(p([1, 2, 3, 4, 5]), { regularThrough: 14 }), null); assert.equal(usualRange(p([0, 0, 0, 0, 0, 0]), { regularThrough: 14 }).spread, null);
});
test('position statistics: worked out from a made-up box score, and an amount that isn’t there is never a zero', () => {
  const rb = { rush_att: 30, share_rush_att: 60, rush_yds: 120, rec_yds: 30, rush_tds: 1, rec_tds: 2, targets: 7 }, amount = (k, b) => STATS[k].amount(b), rate = (k, b) => STATS[k].rate(b);
  assert.deepEqual([amount('rush', rb), amount('rushyds', rb), amount('recyds', rb), amount('td', rb)], [30, 120, 30, 3], 'rushing and receiving yards are two statistics, and TD is the only sum'); assert.equal(rate('rshare', rb), 60); assert.equal(rate('tshare', rb), null, 'his part of his team’s targets isn’t known'); assert.equal(amount('recyds', { rush_yds: 5 }), null); assert.equal(amount('td', { rush_tds: 2 }), null, 'half a sum isn’t the sum');
  assert.equal(amount('fg', { fg_made: 0, fg_att: 0 }), 0, 'he made none'); assert.equal(rate('fgp', { fg_made: 0, fg_att: 0 }), null, 'no tries is no percentage'); assert.equal(rate('pavg', { punts: 4, punt_yds: 180 }), 45);
  assert.deepEqual(Object.keys(PRODUCTION).sort(), ['DB', 'DL', 'IDP', 'LB', 'PK', 'PN', 'QB', 'RB', 'TE', 'WR']); assert.deepEqual(Object.keys(CHANCES).sort(), ['DB', 'DL', 'IDP', 'LB', 'QB', 'RB', 'TE', 'WR'], 'a kicker has no chances counted');
});
test('a cut today, by season: four contracts priced by hand from the rule (D1)', () => {
  // The guarantee is 75% of the total value; what has been earned is each finished season plus 16 of 17 weeks of this one. Through Week 16 of 2026.
  const by = (last) => team.rows.find((r) => r.name.endsWith(last)), nets = (r) => cutEffect(r, 2026).years.map((y) => y.net), left = (tcv, now) => Math.round(tcv * 0.75 - (now * 16) / 17);
  const cousins = by('Cousins'); assert.deepEqual(cousins.years, [5000, 15000]); assert.equal(cousins.cut.cost, 10294); assert.equal(left(20000, 5000), 10294); assert.equal(cousins.chargeSeason, 2027); assert.deepEqual(nets(cousins), [5000, 4706, 0]);
  const bijan = by('Bijan Robinson'); assert.deepEqual(bijan.years, [14000, 56000]); assert.equal(bijan.cut.cost, left(70000, 14000)); assert.deepEqual(nets(bijan), [14000, 16676, 0]);
  const crosby = by('Crosby'); assert.deepEqual(crosby.years, [8000, 8000, 8000]); assert.equal(crosby.cut.cost, left(24000, 8000)); assert.deepEqual(nets(crosby), [8000, -2471, 8000]);
  const styles = by('Styles'); assert.equal(styles.cut.cost, left(6000, 2000)); assert.deepEqual(nets(styles), [2000, -618, 2000]);
});
test('Next Season: signed players, salaries, needs and limits equal a count of MFL’s own rows', () => {
  onPage(() => {
    const d = openDesk(S, team), rows = depthOf(d), pos = (r) => ({ DT: 'DL', DE: 'DL', CB: 'DB', S: 'DB' }[r.position] ?? r.position), who = new Map(S.rosters.rows.map((r) => [String(r.playerId), pos(r)])), active = mine.filter((r) => r.rosterStatus !== 'TAXI_SQUAD'), next = active.filter((r) => r.remainingYears >= 2);
    const NEED = { QB: 1, RB: 2, WR: 2, TE: 1, PK: 1, PN: 1, DL: 2, LB: 2, DB: 2 };
    for (const r of rows) { const is = (c) => who.get(String(c.playerId)) === r.pos; assert.deepEqual(r.signed.map((x) => x.id).sort(), next.filter(is).map((c) => String(c.playerId)).sort(), r.pos); assert.deepEqual(r.ending.map((x) => x.id).sort(), mine.filter((c) => c.remainingYears === 1 && is(c)).map((c) => String(c.playerId)).sort(), r.pos); assert.equal(r.need, NEED[r.pos], r.pos); assert.equal(r.short, r.signed.length < NEED[r.pos] ? NEED[r.pos] - r.signed.length : null, r.pos); }
    const lim = d.none.lim[1]; assert.equal(lim.players, next.length); assert.equal(d.none.base[1], rows.reduce((a, r) => a + r.cost, 0), 'the positions add up to the signed salaries'); assert.equal(lim.three, next.filter((r) => r.remainingYears === 4 && !/^Rookie/.test(r.contractStatus)).length, 'three years left next season means four today, which no contract has');
    const text = drawn(NextSeasonSummary(d)).textContent; assert.match(text, new RegExp(`^${next.length} of 27 players signed for 2027`)); assert.match(text, /Coverage is whether the starting spots can be filled\. One QB has to start; a second is a choice for the superflex\. Strength is how the players who would fill them scored in 2026/); assert.match(text, /doesn’t assume an injured player returns healthy/); assert.match(text, /0 of 6 used/); assert.match(text, /of 5 used/); assert.match(text, /counts only in a season when it still has three years left, whatever length it was signed for/); assert.doesNotMatch(text, /undefined|NaN|Optional|Closing next/i);
  });
});
