// What a game is, once. Three different weeks must never be mixed: he played and had none, his statistics are missing, and he didn't play. Every section must give the same figure a game.
// Expected answers are worked out by hand from made-up weeks, or counted here straight from the saved copy and apart from the app's own code.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { APP, walk } from './lib/files.mjs';
import { readPinnedProjection } from '../scripts/lib/hosted_snapshot.mjs';
import { readStatistics } from '../scripts/lib/statistics_snapshot.mjs';
import { withChances } from './lib/chances.mjs';
import { playerIndex } from '../src/data/player_index.js';
import { GAME_NOTE, GAME_WORDS, aGame, coverWords, sortSums, sortWeeks, weekState } from '../src/data/games.js';
import { boxTotals, boxesFromSums, opportunities, pastIndex, recentIndex, statColumns, statReader } from '../src/data/statistics_model.js';
import { USE } from '../src/data/statistics_columns.js';
import { STATS } from '../src/data/football_stats.js';
import { rolesOf } from '../src/data/market_finds.js';
import { usageOf, recentWeeks } from '../src/data/market_facts.js';
import { changeLines } from '../src/data/stat_trends.js';

const book = readStatistics(APP), index = playerIndex(readPinnedProjection(APP)), THROUGH = 14, LATEST = Math.min(index.through, book.seasons[2026].through), near = (a, b, why) => assert.ok(a === null ? b === null : Math.abs(a - b) < 1e-9, `${why}: ${a} is not ${b}`);
const made = (players, more, through = 5) => withChances({ season: 2026, groups: ['WR'], fields: { WR: ['targets', 'rush_att'] }, seasons: { 2026: { regular: 5, through, players }, 2025: { regular: 5, players: [] } } }, more);
const league = (scores, season = 2026) => ({ season, byId: new Map(Object.entries(scores).map(([id, weeks]) => [id, { id, pos: 'WR', weeks }])) }), targets = (t) => t.targets;

test('one week is one of five things, and a zero, a missing statistic and a missed game are never the same one', () => {
  assert.deepEqual([weekState(8.4, true), weekState(0, true), weekState(0, false), weekState(8.4, false), weekState(null, false), weekState(undefined, false), weekState(null, true), weekState(0, false, false)], ['played', 'played', 'zero', 'missing', 'out', 'out', 'unscored', 'missing']);
  const here = () => true, s = sortWeeks([9, 0, null, 4, null], new Set([1, 5]), [1, 2, 3, 4, 5], true, here); assert.deepEqual(s, { played: [1], zero: [2], missing: [4], unscored: [5], out: [3] });
  assert.deepEqual(sortWeeks([0, 0], new Set(), [1, 2], false, here).zero, [1, 2], 'never listed and only ever 0.0: he had none'); assert.deepEqual(sortWeeks([0, 6], new Set(), [1, 2], false, here), { played: [], zero: [], missing: [1, 2], unscored: [], out: [] }, 'never listed and he scored: his statistics can’t be found, so his 0.0 isn’t read as none either');
});
test('zero production counts as a game with 0', () => {
  const b = boxTotals(made([[1, [[1, 'AAA', 8], [2, 'AAA', 4]]]]), league({ 1: [9, 5, 0, 0, null] }), 1, 5).byId.get('1'); assert.deepEqual([b.lines, b.games, b.zero, b.missing], [2, 4, 2, 0]); assert.equal(aGame(b, targets), 3);
  const none = boxTotals(made([]), league({ 2: [0, null, 0, null, null] }), 1, 5).byId.get('2'); assert.deepEqual([none.games, aGame(none, targets)], [2, 0], 'someone the box scores never list, scored 0.0 twice');
});
test('a missing statistic is left out of both sides, and is said to be missing', () => {
  const all = boxTotals(made([[1, [[1, 'AAA', 8], [2, 'AAA', 4]]]]), league({ 1: [9, 5, 7, null, null], 3: [6, null, null, null, null] }), 1, 5), b = all.byId.get('1'); assert.deepEqual([b.games, b.missing, aGame(b, targets)], [2, 1, 6], 'not 4, which would call Week 3 a zero');
  assert.deepEqual([all.byId.has('3'), all.missing.get('3'), all.missing.get('1')], [false, 1, 1]); assert.equal(aGame(all.byId.get('3'), targets), null);
  const short = made([[1, [[1, 'AAA', 8]]]], {}, 2); assert.deepEqual([boxTotals(short, league({ 1: [9, 0, 7, 7, 7] }), 1, 5).byId.get('1').games, boxTotals(short, league({ 1: [9, 0, 7, 7, 7] }), 3, 5)], [2, null], 'weeks the box scores haven’t reached aren’t in it at all');
});
test('a player who didn’t play has no game that week, and one who never played has no figure', () => {
  const all = boxTotals(made([[1, [[1, 'AAA', 8], [4, 'AAA', 5]]]]), league({ 1: [9, null, null, null, null], 2: [null, null, null, null, null] }), 1, 5), b = all.byId.get('1');
  assert.equal(all.byId.has('2'), false); assert.deepEqual([b.totals.targets, b.games, b.unscored, aGame(b, targets)], [13, 1, 1, 8], 'a box score in a week MFL has no score for stays in his total and out of the figure a game');
  assert.equal(aGame(undefined, targets), null); assert.equal(aGame({ games: 0, counted: { targets: 0 } }, targets), null); assert.equal(aGame({ games: 3, counted: {} }, targets), null, 'an amount nobody has isn’t 0');
});
test('a 0.0 is read as no production only when the box score that would have named him is here', () => {
  const scores = league({ 1: [9, 0, null, null, null] }), line = [[1, [[1, 'AAA', 8]]]], of = (more) => boxTotals(made(line, more), scores, 1, 5), late = { each: (team, week) => (team === 'AAA' && week === 2 ? null : [30, 20, 200, 25, 3]) };
  assert.deepEqual([of().byId.get('1').games, of().byId.get('1').zero, aGame(of().byId.get('1'), targets)], [2, 1, 4]);
  const gone = of(late).byId.get('1'); assert.deepEqual([gone.games, gone.zero, gone.missing, aGame(gone, targets)], [1, 0, 1, 8], 'one team’s file is late, and nobody knows it isn’t his'); assert.equal(of({ ...late, on: { 1: [[2, 'BBB']] } }).byId.get('1').zero, 1, 'he was on the other team, whose box score is here');
  const { team_chances, ...without } = made(line); assert.equal(boxTotals(without, scores, 1, 5).byId.get('1').zero, 0, 'a copy that can’t say which box scores it has proves nothing');
});
test('a figure that some of his games aren’t in says how many are', () => {
  const b = boxTotals(made([[1, [[1, 'AAA', 8], [2, 'AAA', 4]]]]), league({ 1: [9, 5, 7, 0, null] }), 1, 5).byId.get('1'); assert.deepEqual(b.cover, { used: 3, of: 4, least: false }); assert.equal(coverWords(b), 'From 3 of his 4 games. Statistics for the other one are missing.');
  const whole = boxTotals(made([[1, [[1, 'AAA', 8]]]]), league({ 1: [9, 0, null, null, null] }), 1, 5).byId.get('1'); assert.deepEqual([whole.cover, coverWords(whole), coverWords(undefined)], [null, null, null]);
});
test('only the weeks kept for a player are counted', () => {
  const b = boxTotals(made([[1, [[1, 'AAA', 8], [2, 'AAA', 4], [5, 'AAA', 6]]]]), league({ 1: [9, 5, 0, null, 7] }), 1, 5, { only: new Map([['1', new Set([2, 3, 5])]]) }).byId.get('1'); assert.deepEqual([b.lines, b.games, aGame(b, targets)], [2, 3, 10 / 3]);
});
test('a season kept only as sums: a figure when the two counts can both be right, and nothing when they can’t', () => {
  assert.deepEqual(sortSums([9, 5, 0, null], 2), { games: 3, zero: 1 }); assert.deepEqual(sortSums([9, 5, 0], 3), { games: 3, zero: 0 }); assert.deepEqual(sortSums([0, 0], 0), { games: 2, zero: 2 });
  assert.equal(sortSums([9, 5, 7], 2), null, 'three weeks with points and two box scores: one is missing'); assert.equal(sortSums([9, 5], 3), null, 'more box scores than scores'); assert.equal(sortSums([null, null], 0), null); assert.equal(sortSums([9], 0), null);
  const old = { season: 2026, groups: ['WR'], fields: { WR: ['targets', 'rush_att'] }, seasons: { 2025: { regular: 3, players: [[1, 0, 'AAA', [9, 5, 0], [2, 12]], [2, 0, 'AAA', [9, 5, 7], [2, 12]], [3, 0, null, [0], 0], [4, 0, null, [5], 0]] } } }, all = boxTotals(old, league({ 1: [9, 5, 0], 2: [9, 5, 7], 3: [0], 4: [5] }, 2025), 1, 3), of = (id) => aGame(all.byId.get(id), targets);
  assert.deepEqual([of('1'), of('2'), of('3'), of('4')], [4, null, 0, null]); assert.equal(all.byId.get('2').totals.targets, 12, 'his total is still known'); assert.deepEqual([...all.missing], [['2', 3], ['4', 1]]);
  const live = boxesFromSums([{ mfl_id: 1, games: 2, s: { targets: 12 } }, { mfl_id: 2, games: 2, s: { targets: 12 } }, { mfl_id: 9, s: { targets: 1 } }], league({ 1: [9, 5, 0], 2: [9, 5, 7] }), 3); assert.deepEqual(['1', '2', '9'].map((id) => aGame(live.byId.get(id), targets)), [4, null, null]);
});

test('every section gives the same figure for the same player and weeks, and it is the one counted here from the saved copy', () => {
  const box = boxTotals(book, index, 1, THROUGH), reader = new Map(['QB', 'RB', 'WR', 'TE'].map((pos) => [pos, statReader({ box, each: 'game', positionOf: (id) => index.byId.get(id)?.pos })])), roles = rolesOf(book, index), use = usageOf(book, index);
  const [from, to] = recentWeeks(LATEST), trends = new Map(changeLines({ index, book, players: index.players, windows: { recent: [from, to], before: [1, from - 1] } }).map((r) => [r.p.id, r])), lines = new Map(book.seasons[2026].players.map(([id, weeks]) => [String(id), new Map(weeks.map((w) => [w[0], w]))]));
  // by hand: his targets and rushes over the scored weeks from a to b, a 0.0 with no line counting as none, a scored week with no line left out
  const hand = (p, a, b, keys) => { const mine = lines.get(p.id), at = keys.map((k) => book.fields[p.pos].indexOf(k) + 2); if (!mine) return null; let games = 0, all = 0; for (let w = a; w <= b; w++) { const score = p.weeks[w - 1], row = mine.get(w); if (typeof score !== 'number' || (!row && score !== 0)) continue; games++; for (const i of at) all += row?.[i] ?? 0; } return games ? all / games : null; };
  let checked = 0, zeros = 0;
  for (const p of index.players) {
    if (!['RB', 'WR', 'TE'].includes(p.pos) || !lines.has(p.id)) continue; const b = box.byId.get(p.id), want = hand(p, 1, THROUGH, ['targets']); if (want === null) continue; checked++; zeros += b.zero ? 1 : 0;
    near(USE[p.pos].find((c) => c.key === 'u:tgt').value(b), want, p.name + ', Statistics table and comparison'); near(reader.get(p.pos).value(p.id, statColumns([p.pos], book).find((c) => c.key === 's:Receiving:Targets').key), want, p.name + ', every-figure columns');
    near(aGame(b, STATS.tgt.amount), want, p.name + ', roster Performance'); near(roles(p).season, hand(p, 1, LATEST, ['targets', 'rush_att']), p.name + ', Market season');
    const lately = hand(p, from, to, ['targets', 'rush_att']), t = trends.get(p.id); near(roles(p).now, lately, p.name + ', Market last four'); near(use(p).now, lately, p.name + ', Market signals'); if (t) near(t.recent.use, lately, p.name + ', Trends');
  }
  assert.ok(checked > 400 && zeros > 100, `${checked} players, ${zeros} with a game that had no statistic`);
});
test('the saved copy, this season: every scored week is sorted, and the count is the one PPG uses', () => {
  const box = boxTotals(book, index, 1, THROUGH), by = { zero: 0, missing: 0, unscored: 0 }; let same = 0;
  for (const p of index.players) { const b = box.byId.get(p.id), scored = p.weeks.slice(0, THROUGH).filter((v) => typeof v === 'number').length, left = box.missing.get(p.id) ?? 0; if (!scored) continue; assert.equal((b?.games ?? 0) + left, scored, p.name); if (!left) { same++; assert.equal(b.games, p.games, p.name + ': one count for points and statistics'); } if (b) for (const k of Object.keys(by)) by[k] += b[k]; }
  assert.ok(same > 1500); assert.ok(box.missing.size <= 8, `${box.missing.size} players with a scored week and no statistics`); assert.ok(by.zero > 2000 && by.unscored <= 9 && by.missing <= 6, JSON.stringify(by));
});
test('every past season: a figure a game never uses more games than MFL scored, and few can’t be given', () => {
  for (const year of Object.keys(book.seasons).map(Number).filter((y) => y !== 2026)) {
    const past = pastIndex(book, year, index), box = boxTotals(book, past, 1, book.seasons[year].regular); let without = 0;
    for (const [id, b] of box.byId) { const p = past.byId.get(id); if (b.games === null) { without++; continue; } assert.equal(b.games, p.games, `${year} ${id}`); assert.ok(b.lines <= b.games, `${year} ${id}`); }
    // his box scores and MFL's weeks for the season can't both be right: no figure is given. 29 of 1,494 in 2011 is the most.
    assert.ok(without <= (year < 2015 ? 30 : 13), `${year}: ${without} without a figure`);
  }
});
test('the last four scored weeks: the same count as his PPG over them', () => {
  const recent = recentIndex(index), only = new Map(recent.players.map((p) => [p.id, new Set(p.recentWeeks)])), box = boxTotals(book, recent, recent.from, recent.to, { only }); let checked = 0;
  for (const p of recent.players) { const b = box.byId.get(p.id); if (!b || box.missing.has(p.id) || p.recentWeeks.some((w) => w > box.through)) continue; checked++; assert.equal(b.games, p.recentWeeks.length, p.name); } assert.ok(checked > 800, String(checked));
});

test('only games.js divides a statistic by games, and no page counts box scores as games', () => {
  const files = walk(path.join(APP, 'src')).filter((f) => f.endsWith('.js')).map((f) => [path.relative(APP, f), fs.readFileSync(f, 'utf8').replace(/from '[^']*'/g, '').replace(/^\s*(?:\/\/|\/?\*).*$/gm, '')]), found = (re, but = []) => files.filter(([f, t]) => !but.includes(f) && re.test(t)).map(([f]) => f);
  assert.deepEqual(found(/\/\s*(?:\w+(?:\?\.|\.))*(?:lines|nflGames)\b/), [], 'divided by box scores'); assert.deepEqual(found(/(?<!\.points\s?)\/\s*(?:b|box|x\.box|r\.box|z|nfl|mine)\??\.games\b/, ['src/data/games.js']), [], 'its own division (points a game are PPG, and MFL counts the same weeks)');
  assert.deepEqual(files.filter(([f, t]) => f !== 'src/data/games.js' && /boxTotals/.test(t) && /\.counted\b/.test(t)).map(([f]) => f), [], 'the counted sums are read through aGame()'); assert.deepEqual(found(/per NFL game|divide by NFL games|NFL games not available/), [], 'the old words');
  assert.equal(GAME_WORDS, 'per week with an MFL score'); assert.match(GAME_NOTE, /0\.0 included.*counts as 0.*isn’t a game.*missing is left out/);
});
