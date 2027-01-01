// How often a player was there to play (SPEC_AVAILABILITY) and a quarterback's Top-12 share (SPEC_CONSISTENCY), both approved December 31, 2026.
// The figures for named players were worked out apart, from the same rosters, by the reporting register's own script.
import test from 'node:test';
import assert from 'node:assert/strict';
import { APP } from './lib/files.mjs';
import { readPinnedProjection } from '../scripts/lib/hosted_snapshot.mjs';
import { readStatistics } from '../scripts/lib/statistics_snapshot.mjs';
import { playerIndex, indexBefore } from '../src/data/player_index.js';
import { availability, leftOutWords, missedWords, playedWeeks, rosterWeeks, topTwelveWeeks } from '../src/data/starter_level.js';

const index = playerIndex(readPinnedProjection(APP)), book = readStatistics(APP), who = (name) => { const l = index.players.filter((p) => p.name === name); assert.equal(l.length, 1, name); return l[0]; };
const of = (name, span) => { const p = who(name); return availability(p, index, rosterWeeks(book, index, p.id), span); };
const made = (points) => ({ id: 'x', pos: 'WR', finishes: points.map((v, i) => ({ week: i + 1, points: v, place: v === null ? null : 1 })) }), ix = (n) => ({ season: 2026, regularThrough: n });

test('each letter: what counts against him, what is left out and said, and a bye, which is neither', () => {
  const a = availability(made([9, null, null, null, null, null, null, null, null, null]), ix(10), 'AAIRSEQNBU');
  assert.deepEqual(a.missed, [[2, 'A'], [3, 'I'], [4, 'R'], [5, 'S'], [6, 'E']]); assert.deepEqual([a.played, a.of, a.left], [1, 6, { N: 1, Q: 1, U: 1 }]); assert.ok(Math.abs(a.share - 100 / 6) < 1e-9); assert.equal(a.small, true);
  assert.equal(leftOutWords(a), 'no team 1, practice squad 1, status unknown 1'); assert.equal(missedWords(a), 'active, no score Week 2; inactive Week 3; reserve list Week 4; suspended Week 5; exempt list Week 6'); assert.doesNotMatch(missedWords(a), /injur/i);
});
test('a game he played always counts, whatever the roster called him that week', () => {
  const a = availability(made([9, 0, 5, 7, 3]), ix(5), 'QNBUR'); assert.deepEqual([a.played, a.of, a.share, a.missed.length, leftOutWords(a)], [5, 5, 100, 0, '']);
});
test('no roster record is no figure, no game that applies is no percent, and a week the rosters don’t cover is unknown', () => {
  const p = made([null, null, null]); assert.equal(availability(p, ix(3), null), null); assert.equal(availability(p, ix(3), undefined), null); assert.equal(availability(p, ix(3), 'NQB').share, null); assert.equal(availability(p, ix(3), 'RRR').share, 0, 'three games he could have played is a real 0%');
  assert.equal(leftOutWords(availability(p, ix(3), 'A')), 'status unknown 2'); assert.equal(rosterWeeks(book, { ...index, season: 2025 }, who('Josh Allen').id), undefined, 'an earlier season isn’t on file'); assert.equal(rosterWeeks({}, index, '1'), undefined); assert.equal(rosterWeeks(book, index, 'nobody'), null);
});
test('the seven check players, Weeks 1 to 14', () => {
  for (const [name, share, played, all, left] of [['Austin Ekeler', 100, 10, 10, 'no team 3'], ['Najee Harris', 83, 5, 6, 'no team 8'], ['Jaydon Blue', 80, 4, 5, 'practice squad 7, status unknown 1'], ['Elijah Mitchell', 100, 3, 3, 'no team 8, practice squad 2'], ['Puka Nacua', 54, 7, 13, ''], ['Joe Flacco', 23, 3, 13, ''], ['Kirk Cousins', 100, 14, 14, '']]) {
    const a = of(name); assert.deepEqual([Math.round(a.share), a.played, a.of, leftOutWords(a)], [share, played, all, left], name); }
  const count = (a) => Object.fromEntries(['A', 'I', 'R', 'S', 'E'].map((k) => [k, a.missed.filter(([, c]) => c === k).length])); assert.deepEqual(count(of('Puka Nacua')), { A: 0, I: 2, R: 1, S: 3, E: 0 }); assert.equal(count(of('Joe Flacco')).A, 10);
  assert.equal(who('Joe Flacco').games, 4, 'PPG still counts his 0.0');
});
test('for everybody: the parts add up to the weeks, the games are the ones he played, and an earlier view counts nothing later', () => {
  let n = 0; for (const p of index.players) { const letters = rosterWeeks(book, index, p.id); if (!letters) continue; n++; const a = availability(p, index, letters), played = new Set(playedWeeks(p, index).map((f) => f.week)); assert.equal(a.played, played.size, p.id); assert.equal(a.of, a.played + a.missed.length);
    const byes = [...letters].filter((c, i) => c === 'B' && i < index.regularThrough && !played.has(i + 1)).length; assert.equal(a.of + a.left.N + a.left.Q + a.left.U + byes, index.regularThrough, p.id); }
  assert.ok(n > 1900, `${n}`); assert.equal(book.availability.through, book.seasons[2026].through); assert.ok(Object.values(book.availability.weeks).every((v) => v.length === book.availability.through && /^[AIRSEQNBU]+$/.test(v)));
  const early = indexBefore(index, 5), p = early.byId.get(who('Kirk Cousins').id); assert.deepEqual([availability(p, early, rosterWeeks(book, early, p.id)).of], [4]); assert.deepEqual([of('Kirk Cousins', { from: 11, to: 14 }).of], [4]);
});
test('Top-12: ranked at half the weeks, the count always there, equal fractions equal and rounded ones not', () => {
  const line = (name, from, to) => { const t = topTwelveWeeks(who(name), index, { from, to }); return [t.top, t.games, t.few]; };
  assert.deepEqual(line('Brock Purdy', 1, 4), [4, 4, false]); assert.deepEqual(line('Josh Allen', 1, 4), [3, 4, false]); assert.deepEqual(line('Bryce Young', 1, 6), [4, 5, false]); assert.deepEqual(line('Brock Purdy', 11, 14), [3, 3, false]); assert.deepEqual(line('Brock Purdy', 1, 14), [10, 12, false]);
  for (const [from, to, n] of [[1, 4, 41], [1, 6, 37], [11, 14, 38], [1, 14, 31]]) assert.equal(index.players.filter((p) => { const t = topTwelveWeeks(p, index, { from, to }); return t && !t.few; }).length, n, `Weeks ${from} to ${to}`);
  const t = topTwelveWeeks(who('Bryce Young'), index, { from: 1, to: 14 }), allen = topTwelveWeeks(who('Josh Allen'), index), burrow = topTwelveWeeks(who('Joe Burrow'), index); assert.deepEqual([t.top, t.games], [9, 13]); assert.ok(t.share === allen.share && t.share === burrow.share, 'three share a place'); assert.equal(topTwelveWeeks(who('Josh Allen'), index, { from: 1, to: 6 }).small, true);
});
