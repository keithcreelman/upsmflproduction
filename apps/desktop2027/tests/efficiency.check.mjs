// Efficiency, the weeks side by side, projections and when they were read, and what counts as a starter's week. Expected answers are worked out by hand from made-up
// plays, or are the league server's own totals for four players (December 27, 2026), which its code adds up apart from the copy saved here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { APP } from './lib/files.mjs';
import { readPinnedProjection } from '../scripts/lib/hosted_snapshot.mjs';
import { readStatistics } from '../scripts/lib/statistics_snapshot.mjs';
import { onPage, drawn } from './lib/planner_page.mjs';
import { FIGURES, FLOOR, SHOWS, efficiencySums, figureOf, margin, middleOf } from '../src/data/efficiency.js';
import { CHANCES, STATS } from '../src/data/football_stats.js';
import { CATEGORIES, LINEUPS, STARTABLE_LEAST, categoryOf, scoreLadder, scoringSplit, splitReady, usualSplit, availability, playedWeeks, startersAWeek, startableWeeks } from '../src/data/starter_level.js';
import { indexBefore, playerIndex } from '../src/data/player_index.js';
import { officeTeam } from '../src/data/cap_team.js';
import { openDesk } from '../src/components/front_office/desk.js';
import { doesKeys, formColumns, usualFor, hasChances, hasPlays } from '../src/components/front_office/performance_view.js';
import { weekFacts, runWeeks, runAverage } from '../src/components/front_office/matchup_view.js';
import { EVERY, SPLITS, PLAYS, PRESETS } from '../src/components/front_office/roster_presets.js';

const S = readPinnedProjection(APP), index = playerIndex(S), real = readStatistics(APP), posOf = (id) => index.byId.get(id)?.pos, near = (a, b, by = 1e-9, why = '') => assert.ok(Math.abs(a - b) <= by, `${why} ${a} is not ${b}`);
// A quarterback, a running back and a receiver over three weeks
const pos = { 1: 'QB', 2: 'RB', 3: 'WR' }, made = { efficiency: { season: 2026, through: 3, fields: { QB: ['dropbacks', 'dropback_epa', 'rated_throws', 'over_expected'], RB: ['runs', 'good_runs'], WR: ['looks', 'look_epa'] }, players: [[1, [[1, 60, 9, 50, 100], [2, 40, -4, 50, -50], [3, 500, 500, 500, 500]]], [2, [[1, 99, 50]]], [3, [[1, 25, 5], [2, 25, -10]]]] } };

test('sums stop at the last week asked for, and a copy without those weeks has none', () => {
  const s = efficiencySums(made, 2026, 1, 2, (id) => pos[id]); assert.deepEqual(s.get('1'), { dropbacks: 100, dropback_epa: 5, rated_throws: 100, over_expected: 50 }); assert.deepEqual(s.get('3'), { looks: 50, look_epa: -5 });
  assert.equal(efficiencySums(made, 2026, 1, 4, () => 'QB'), null, 'Week 4 isn’t in it'); assert.equal(efficiencySums(made, 2025, 1, 2, () => 'QB'), null, 'one season is never read as another'); assert.equal(efficiencySums({}, 2026, 1, 2, () => 'QB'), null); assert.equal(efficiencySums(null, 2026, 1, 2, () => 'QB'), null);
});
test('each figure, by hand: what it is divided by, and how many plays that was', () => {
  const s = efficiencySums(made, 2026, 1, 2, (id) => pos[id]), qb = { pass_att: 90, rush_att: 12 }, rb = { rush_att: 120, rush_yds: 540, targets: 30 }, wr = { targets: 50, receptions: 33, share_targets: 25 };
  assert.deepEqual(figureOf('qepa', 'QB', s.get('1'), qb, { least: 100 }), { value: 0.05, count: 100, enough: true }); assert.deepEqual(figureOf('qcpoe', 'QB', s.get('1'), qb, { least: 100 }), { value: 0.5, count: 100, enough: true }); assert.equal(STATS.passatt.amount(qb), 90, 'an amount is a statistic of its own, with no least number of plays');
  assert.deepEqual(figureOf('ypr', 'RB', s.get('2'), rb, { least: 98 }), { value: 4.5, count: 120, enough: true }); assert.deepEqual(figureOf('cepa', 'WR', s.get('3'), wr, { least: 49 }), { value: -0.1, count: 50, enough: true }); assert.equal(STATS.tshare.rate(wr), 25); assert.equal(figureOf('catchp', 'WR', s.get('3'), wr, { least: 49 }).value, 66);
});
test('too few plays: no value to show or to sort by, only the count; one more play and there is one', () => {
  assert.deepEqual(figureOf('rsucc', 'RB', { runs: 97, good_runs: 50 }, { rush_att: 97 }, { least: 98 }), { value: null, count: 97, enough: false }); near(figureOf('rsucc', 'RB', { runs: 98, good_runs: 49 }, {}, { least: 98 }).value, 50);
  assert.equal(figureOf('rsucc', 'RB', undefined, { rush_att: 200 }, { least: 98 }), null, 'no plays on record isn’t a zero'); assert.equal(figureOf('qepa', 'RB', { dropbacks: 200, dropback_epa: 1 }, {}, { least: 98 }), null, 'another position’s figure'); assert.equal(STATS.tgt.amount({}), null); assert.equal(figureOf('catchp', 'WR', {}, {}, { least: 49 }), null); assert.equal(figureOf('catchp', 'WR', {}, undefined, { least: 49 }), null);
  const boxes = new Map([['a', { totals: {} }], ['b', { totals: {} }], ['c', { totals: {} }], ['d', { totals: {} }]]), sums = new Map([['a', { looks: 50, look_epa: 5 }], ['b', { looks: 50, look_epa: 10 }], ['c', { looks: 50, look_epa: 20 }], ['d', { looks: 3, look_epa: 30 }]]); assert.deepEqual(middleOf('cepa', 'WR', sums, boxes, () => 'WR', 49), { value: 0.2, players: 3 }, 'three plays at ten points each don’t move the middle');
});
test('small samples: shown only when asked for, from ten plays up, never called enough, and with how far off they could be', () => {
  const few = { looks: 25, look_epa: 10 }, box = { targets: 25, receptions: 20 }; assert.deepEqual(figureOf('cepa', 'WR', few, box, { least: 49 }), { value: null, count: 25, enough: false }, 'the default list'); assert.deepEqual(figureOf('cepa', 'WR', few, box, { least: 49, small: true }), { value: 0.4, count: 25, enough: false });
  assert.equal(FLOOR, 10); assert.equal(figureOf('cepa', 'WR', { looks: 9, look_epa: 9 }, box, { least: 49, small: true }).value, null, 'nine is a count and nothing more'); assert.equal(figureOf('cepa', 'WR', { looks: 50, look_epa: 5 }, box, { least: 49, small: true }).enough, true);
  near(margin('cepa', 25), 0.528, 1e-9, 'twice 1.32 over 5'); near(margin('rsucc', 100), 9.82); near(margin('qepa', 25), 0.5); assert.equal(margin('ypr', 25), null, 'never measured, so no figure is made up'); assert.equal(margin('cepa', 0), null);
  const boxes = new Map([['a', { totals: {} }], ['b', { totals: {} }]]); assert.deepEqual(middleOf('cepa', 'WR', new Map([['a', { looks: 50, look_epa: 5 }], ['b', few]]), boxes, () => 'WR', 49), { value: 0.1, players: 1 }, 'the NFL middle never counts a small sample');
});
test('the saved plays add up to the league server’s own totals, Weeks 1–15', () => {
  const s = efficiencySums(real, 2026, 1, 15, posOf), at = (id) => s.get(id);
  near(at('10700').over_expected / at('10700').rated_throws, 1, 0.051); assert.equal(at('16161').runs, 258); near(100 * at('16161').good_runs / 258, 42.6, 0.051); assert.equal(at('16211').looks, 93); near(at('16211').look_epa / 93, 0.21, 0.00051); assert.equal(at('16212').looks, 69); near(at('16212').look_epa / 69, 0.119, 0.00051);
  assert.equal(real.efficiency.season, 2026); assert.deepEqual(Object.keys(real.efficiency).sort(), ['fields', 'players', 'season', 'through'], 'one season, and no way to add another in');
});
test('efficiency is for its own position, is there to add, and is in no view’s usual columns', () => {
  for (const pos of Object.keys(SHOWS)) { assert.deepEqual(doesKeys(pos, 'plays'), CHANCES[pos], pos); assert.deepEqual(CHANCES[pos].slice(0, 2), SHOWS[pos], `${pos}: his rates come first`); } assert.deepEqual(doesKeys('all', 'plays'), ['ef']); assert.deepEqual(doesKeys('LB', 'plays'), ['qbh', 'tfl'], 'a defender has chances and no rate'); assert.deepEqual([hasPlays('TE'), hasPlays('DB'), hasPlays('PK'), hasPlays('all')], [true, false, false, true]); assert.deepEqual([hasChances('TE'), hasChances('DB'), hasChances('PK'), hasChances('all')], [true, true, false, true]);
  assert.deepEqual(PLAYS.slice(1).sort(), Object.keys(FIGURES).sort()); for (const k of PLAYS) { assert.ok(EVERY.includes(k)); for (const [n, p] of Object.entries(PRESETS)) assert.ok(!p.columns.some(([c]) => c === k), `${n} has ${k}`); }
});
test('starters a week are counted from the lineups, and a week counts when he is among that many', () => {
  const by = {}; for (const p of index.players) for (let w = 0; w < 14; w++) if (p.lineups?.[w]?.started) by[p.pos] = (by[p.pos] ?? 0) + 1; const got = startersAWeek(index); for (const k of Object.keys(got)) assert.equal(got[k], Math.round(by[k] / 14), k); assert.equal(got.PK, 12); assert.equal(got.PN, 12); assert.ok(got.WR > 2.5 * 12, `${got.WR} receivers start`);
  const p = { pos: 'WR', finishes: [{ week: 1, place: got.WR, points: 9 }, { week: 2, place: got.WR + 1, points: 8 }, { week: 3, place: 1, points: 40 }, { week: 4, place: null, points: null }, { week: 15, place: 1, points: 50 }] }; const { share, ...rest } = startableWeeks(p, index); assert.deepEqual(rest, { top: 2, games: 3, line: got.WR, few: true }, 'a week with no score isn’t a game, and Week 15 is the playoffs'); near(share, 200 / 3);
  assert.equal(startableWeeks({ pos: 'WR', finishes: [] }, index), null); assert.equal(startersAWeek({ season: 2026, regularThrough: 14, players: index.players.slice(0, 20) }), null, 'half the lineups is no count at all');
});
test('startable weeks, against counts made from MFL’s own weekly files by a separate program', () => {
  // [player, weeks at or above the line, games, line]: a kicker's 12 against a receiver's 39, a 0.0 week that counts as a game (13163, Week 8), ties at the line, and byes and missed games left out
  const want = { 10700: [12, 14, 22], 16161: [12, 13, 31], 14832: [12, 13, 39], 16212: [6, 13, 16], 16680: [8, 13, 12], 14985: [11, 13, 12], 14225: [3, 13, 26], 14169: [6, 13, 27], 15850: [3, 11, 31], 14086: [6, 13, 31], 14168: [1, 5, 27], 13163: [0, 12, 39] };
  for (const [id, list] of Object.entries(want)) { const t = startableWeeks(index.byId.get(id), index); assert.deepEqual([t.top, t.games, t.line], list, id); near(t.share, (100 * list[0]) / list[1]); assert.equal(t.few, list[1] < 7, id); }
  assert.deepEqual(startersAWeek(index), { QB: 22, RB: 31, WR: 39, TE: 16, PK: 12, PN: 12, DL: 26, LB: 27, DB: 31 }); assert.equal(index.byId.get('13163').finishes[7].points, 0);
  const sum = (l) => l.reduce((a, k) => a + startersAWeek(index)[k], 0); assert.equal(sum(['QB', 'RB', 'WR', 'TE']), 9 * 12, 'nine offensive spots a team: four positions, two flex and the superflex'); assert.equal(sum(['DL', 'LB', 'DB']), 7 * 12, 'seven defensive spots, the defensive flex among them');
});
test('the column gives the percentage and the count, and leaves a player with few games out of the order until asked', () => {
  onPage(() => {
    const d = openDesk(S, officeTeam(S, '0008')), row = (id) => ({ id, pos: index.byId.get(id).pos, player: index.byId.get(id) }), usual = formColumns(d, 'all').stw, early = formColumns(d, 'all', true).stw, text = (c, id) => drawn(c.render(row(id))).textContent.replace(/\s+/g, ' ');
    assert.equal(usual.label, 'Startable weeks'); assert.match(text(usual, '10700'), /86%\s?12 of 14 played/); assert.match(text(usual, '14168'), /20%\s?1 of 5, few games/); near(usual.sortValue(row('10700')), 1200 / 14);
    assert.equal(usual.sortValue(row('14168')), null); assert.equal(early.sortValue(row('14168')), 20); assert.match(formColumns(d, 'WR').stw.sub, /top 39 at WR/);
  });
});
test('availability is its own figure: a missed game never lowers his startable share, and a bye is never a missed game', () => {
  const f = (list) => list.map((points, i) => ({ week: i + 1, points, place: points === null ? null : 1 })), ix = { season: 2026, regularThrough: 8 }, p = (list, more = {}) => ({ id: 'x', pos: 'WR', team: 'DET', bye: 6, finishes: f(list), ...more });
  assert.deepEqual(availability(p([9, null, 9, 0, 9, null, null, 9, 9]), ix), { played: 5, of: 7, missed: [2, 7], share: 500 / 7 }, 'DET is off in Week 6; Week 9 is past the end');
  // he was with SEA (off in Week 11) or BUF (off in Week 7) when he missed Week 7: a bye of either isn't a game he missed
  assert.deepEqual(availability(p([9, null, 9, 0, 9, null, null, 9]), ix, (w) => (w === 7 ? ['BUF', 'DET'] : ['DET'])).missed, [2]); assert.equal(availability(p([9, 9], { team: null }), ix), null, 'no team now, so no count of its games'); assert.equal(availability(p([null, null]), ix), null);
  // from MFL's weekly files, counted apart: Cousins changed teams and missed the bye weeks of neither; White played 5 of 13
  const white = availability(index.byId.get('14168'), index); assert.deepEqual([white.played, white.of], [5, 13]); assert.equal(startableWeeks(index.byId.get('14168'), index).games, 5, 'the share is of the games he played');
});
test('a 0.0 for a game he never entered isn’t a game he played; every other 0.0 is', () => {
  const flacco = index.byId.get('9064'); assert.equal(flacco.finishes[0].points, 0); assert.deepEqual(playedWeeks(flacco, index).map((w) => w.week), [7, 10, 13]); assert.equal(startableWeeks(flacco, index).games, 3); assert.equal(flacco.games, 4, 'MFL’s own count and PPG aren’t changed');
  assert.ok(playedWeeks(index.byId.get('13163'), index).some((w) => w.week === 8 && w.points === 0));
  const zeros = index.players.filter((p) => p.pos).flatMap((p) => p.finishes.filter((w) => w.week <= 14 && w.points === 0)).length; assert.equal(zeros, 2587, 'the number that was checked');
});
test('an earlier week uses nothing from that week or later: lineups, scores, places or the line itself', () => {
  const at = indexBefore(index, 9); assert.deepEqual([at.regularThrough, at.through], [8, 8]); const by = {}; for (const p of index.players) for (let w = 0; w < 8; w++) if (p.lineups?.[w]?.started) by[p.pos] = (by[p.pos] ?? 0) + 1; for (const [k, n] of Object.entries(startersAWeek(at))) assert.equal(n, Math.round(by[k] / 8), k);
  assert.notDeepEqual(startersAWeek(at), startersAWeek(index), 'a real difference, so the test can fail'); assert.ok(at.players.every((p) => p.finishes.length === 8 && p.lineups.length === 8 && p.allWeeks.length === 8 && p.later.length === 0 && p.projected === null));
  // every later week changed to nonsense: what stood before Week 9 is the same
  const bad = { ...S, everyone: { ...S.everyone, rows: S.everyone.rows.map((r) => ({ ...r, weeks: r.weeks.map((v, i) => (i >= 8 && v !== null ? 77 : v)) })) }, playerScores: { ...S.playerScores, rows: S.playerScores.rows.map((r) => ({ ...r, weeks: r.weeks.map((v, i) => (i >= 8 && v !== null ? 77 : v)) })), lineups: S.playerScores.lineups.map((l) => (l.week > 8 ? { ...l, players: l.players.map((x) => ({ ...x, points: x.points === null ? null : 77, status: x.status === 'starter' ? 'nonstarter' : 'starter' })) } : l)) } };
  const other = indexBefore(playerIndex(bad), 9); assert.deepEqual(startersAWeek(other), startersAWeek(at)); for (const id of ['10700', '16161', '14832', '14168']) { assert.deepEqual(startableWeeks(other.byId.get(id), other), startableWeeks(at.byId.get(id), at)); assert.deepEqual([other.byId.get(id).ppg, other.byId.get(id).pointsRank], [at.byId.get(id).ppg, at.byId.get(id).pointsRank]); }
  assert.equal(startersAWeek(indexBefore(index, 1)), null); assert.equal(indexBefore(index, 9), at, 'made once');
});
test('a season whose lineup rules aren’t on record has no line, and seven games is the least at any point in a season', () => {
  assert.equal(startersAWeek({ ...index, season: 2009 }), null); assert.deepEqual(LINEUPS[2026], { spots: 18, teams: 12 }); assert.equal(STARTABLE_LEAST, 7);
  const early = indexBefore(index, 8); assert.equal(startableWeeks(early.byId.get('10700'), early).few, startableWeeks(early.byId.get('10700'), early).games < 7);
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
// ---------- boom, startable, below starter level, bust ----------
/** A made-up league with one position: 12 teams start `places` running backs a week for ten weeks. scores: the backs' points each week, best first. */
const ladderOf = (scores, places = 8, more = {}) => {
  const weeks = 10, players = scores.map((v, i) => ({ id: `r${i}`, pos: 'RB', at: Array.isArray(v) ? v : Array(weeks).fill(v), started: i < places })), line = (w) => players.map((p) => p.at[w]).filter((x) => x !== null).sort((a, b) => b - a);
  const all = players.map((p) => ({ ...p, finishes: p.at.map((points, w) => ({ week: w + 1, points, place: points === null ? null : line(w).indexOf(points) + 1 })), lineups: p.at.map((x) => (p.started && x !== null ? { started: true } : null)) }));
  // the rest of each lineup, so that every week's twelve are all here
  const fill = Array.from({ length: 12 * 18 - places }, (_, i) => ({ id: `f${i}`, pos: 'QB', finishes: Array.from({ length: weeks }, (_, w) => ({ week: w + 1, points: null, place: null })), lineups: Array(weeks).fill({ started: true }) }));
  return { season: 2026, regularThrough: weeks, players: [...all, ...fill], ...more };
};
const each = (ix) => ix.players.filter((p) => p.pos === 'RB').map((p) => scoringSplit(p, ix) && Object.values(scoringSplit(p, ix).count).map((n) => n / 10).join(''));
test('the four categories, worked by hand: places first, then half the last startable score', () => {
  const ix = ladderOf([30, 25, 20, 18, 16, 14, 12, 10, 9.9, 5, 4.9, 0]); assert.deepEqual([scoreLadder(ix).RB.line, scoreLadder(ix).RB.boom, scoreLadder(ix).RB.weeks[0]], [8, 2, { boom: 25, line: 10 }]);
  assert.deepEqual(each(ix), ['1000', '1000', '0100', '0100', '0100', '0100', '0100', '0100', '0010', '0010', '0001', '0001'], 'exactly half is below starter level, a tenth less is a bust');
});
test('ties at either line are all in, and nobody is ever in two', () => {
  assert.deepEqual(each(ladderOf([30, 25, 25, 25, 16, 14, 12, 10, 10, 10, 3])), ['1000', '1000', '1000', '1000', '0100', '0100', '0100', '0100', '0100', '0100', '0001']);
});
test('zero and negative scores: a zero is a game, and a line at or under zero still gives each game one category', () => {
  assert.deepEqual(each(ladderOf([9, 8, 7, 6, 5, 4, 3, 2, 0, -1.5])), ['1000', '1000', '0100', '0100', '0100', '0100', '0100', '0100', '0001', '0001']);
  for (const low of [0, -2]) { const ix = ladderOf([9, 8, 7, 6, 5, 4, 3, low, low - 1, low - 4]); for (const p of ix.players.filter((q) => q.pos === 'RB')) { const t = scoringSplit(p, ix); assert.equal(Object.values(t.count).reduce((a, b) => a + b, 0), 10); } assert.deepEqual(each(ix).slice(7), ['0100', '0001', '0001']); }
});
test('byes, missed games and inactive players: no score is no game; few games are shown and marked', () => {
  const some = [30, null, null, 1, 1, null, null, null, null, null], never = Array(10).fill(null), ix = ladderOf([30, 25, 20, 18, 16, 14, 12, 10, some, never]), t = scoringSplit(ix.players[8], ix);
  assert.deepEqual([t.games, t.count, t.few, t.weeks], [3, { boom: 1, start: 0, below: 0, bust: 2 }, true, [[1, 'boom'], [4, 'bust'], [5, 'bust']]]); assert.equal(scoringSplit(ix.players[9], ix), null); assert.equal(scoringSplit(undefined, ix), null);
  assert.equal(categoryOf({ week: 1, points: null, place: null }, 'RB', ix), null); assert.equal(categoryOf({ week: 11, points: 9, place: 1 }, 'RB', ix), null, 'a playoff week has no line');
});
test('boom and startable together are Startable weeks for every real player, and the four are every game he played', () => {
  let n = 0; for (const p of index.players) { const t = scoringSplit(p, index), all = startableWeeks(p, index); if (!all) { assert.equal(t, null); continue; } n += 1; assert.equal(t.count.boom + t.count.start, all.top, p.name); assert.equal(Object.values(t.count).reduce((a, b) => a + b, 0), all.games, p.name); near(Object.values(t.share).reduce((a, b) => a + b, 0), 100); }
  assert.equal(n, 1714, 'the players a separate program compared, one for one, from MFL’s own files');
});
test('the four categories and what UPS starters did, against counts made from MFL’s weekly files by that program', () => {
  const booms = { QB: 6, RB: 8, WR: 10, TE: 4, DL: 7, LB: 7, DB: 8, PK: 3, PN: 3 }; for (const [k, n] of Object.entries(booms)) assert.equal(scoreLadder(index)[k].boom, n, k);
  const usual = { QB: [23, 53, 13, 11, 313], RB: [25, 44, 21, 11, 426], WR: [20, 38, 25, 17, 536], TE: [17, 33, 25, 26, 227], DL: [12, 19, 25, 44, 358], LB: [14, 41, 33, 13, 379], DB: [8, 23, 46, 23, 431], PK: [11, 32, 40, 17, 168], PN: [14, 33, 29, 24, 168] };
  for (const [k, [a, b, c, d, n]] of Object.entries(usual)) { const u = usualSplit(k, index); assert.deepEqual([...Object.values(u.share).map(Math.round), u.games], [a, b, c, d, n], k); }
  assert.deepEqual(Object.values(scoringSplit(index.byId.get('14832'), index).count), [8, 4, 0, 1]); assert.deepEqual(CATEGORIES.map(([k]) => k), ['boom', 'start', 'below', 'bust']);
  assert.equal(scoringSplit(index.byId.get('9064'), index).games, 3, 'the 0.0 for a game he never entered isn’t a bust');
});
test('an earlier week’s four categories use nothing later, and a season whose zeros weren’t checked has none', () => {
  const at = indexBefore(index, 9), p = '14832', t = scoringSplit(at.byId.get(p), at); assert.ok(t.weeks.every(([w]) => w < 9)); assert.equal(scoreLadder(at).WR.weeks.length, 8);
  const bad = { ...S, everyone: { ...S.everyone, rows: S.everyone.rows.map((r) => ({ ...r, weeks: r.weeks.map((v, i) => (i >= 8 && v !== null ? 77 : v)) })) } }, other = indexBefore(playerIndex(bad), 9); assert.deepEqual(scoringSplit(other.byId.get(p), other).weeks, t.weeks); assert.deepEqual(usualSplit('WR', other), usualSplit('WR', at));
  const old = { ...index, season: 2025 }; assert.equal(splitReady(old), false); assert.equal(scoringSplit(index.byId.get(p), old), null); assert.equal(usualSplit('WR', old), null);
});
test('each category has a column with his share, his count and his position’s, and few games stay out of the order', () => {
  onPage(() => {
    const d = openDesk(S, officeTeam(S, '0008')), row = (id) => ({ id, pos: index.byId.get(id).pos, player: index.byId.get(id) }), c = formColumns(d, 'all'), text = (k, id, cols = c) => drawn(cols[k].render(row(id))).textContent.replace(/\s+/g, ' ');
    assert.match(text('cboom', '14832'), /62%\s?8 of 13\s?WR starters 20%/); assert.match(text('cbust', '14832'), /8%\s?1 of 13\s?WR starters 17%/); near(c.cboom.sortValue(row('14832')), 800 / 13); assert.equal(c.cbust.sortValue(row('14168')), null); assert.match(text('cbust', '14168'), /of 5, few/);
    const headed = formColumns(d, 'all', false, true); assert.doesNotMatch(text('cboom', '14832', headed), /starters/, 'said once, in the heading'); assert.match(text('cboom', index.players.find((p) => p.pos === 'LB' && p.ppg > 8).id, headed), /LB starters \d+%/, 'defenders share a heading, so theirs stays'); assert.equal(usualFor([row('14832')], index, 'cboom'), 'UPS starters 20%'); assert.match(usualFor([row('14832')], index), /^UPS starters: boom 20%, startable only \d+%, below \d+%, bust 17%$/); assert.equal(usualFor([row('14832'), row('9064')], index), null);
    assert.match(text('stw', '14832'), /Boom 8, startable only 4, below starter level 0, bust 1/); assert.match(c.stw.sub, /boom \+ startable only/); assert.match(formColumns(d, 'WR').cboom.sub, /top 10 at WR/); for (const p of ['all', 'WR', 'LB', 'PK']) assert.deepEqual(doesKeys(p, 'split'), SPLITS); assert.deepEqual(doesKeys('QB', 'split'), ['t12', ...SPLITS], 'beside the four, and not one of them'); for (const k of SPLITS) assert.ok(EVERY.includes(k));
  });
});
