// Startable, Boom and Bust: a share is ranked at half the regular-season weeks shown, a total is never ranked, and what a week was never depends on the weeks chosen.
import assert from 'node:assert/strict';
import test from 'node:test';
import { APP } from './lib/files.mjs';
import { readPinnedProjection } from '../scripts/lib/hosted_snapshot.mjs';
import { indexBefore, indexForWeeks, playerIndex } from '../src/data/player_index.js';
import { SMALL_SAMPLE, STARTABLE_LEAST, categoryOf, playedWeeks, scoringSplit, shareLeast, startableWeeks, usualSplit, weeksIn } from '../src/data/starter_level.js';

const S = readPinnedProjection(APP), index = playerIndex(S), who = (name) => index.players.find((p) => p.name === name), of = (p, span) => { const t = scoringSplit(p, index, span); return t ? [t.games, t.count.boom + t.count.start, t.count.boom, t.count.bust] : null; };
const has = (span) => index.players.filter((p) => { const t = scoringSplit(p, index, span); return t && !t.few; }).length;

test('five players over three stretches, against counts made by a separate program from MFL’s weekly files', () => {
  // [games, startable, boom, bust] for Weeks 1–14, 1–6 and 11–14
  const want = { 'Bijan Robinson': [[13, 12, 5, 0], [6, 5, 3, 0], [3, 3, 1, 0]], 'CeeDee Lamb': [[13, 12, 8, 1], [6, 5, 3, 1], [3, 3, 2, 0]], 'Josh Allen': [[13, 12, 6, 1], [6, 6, 3, 0], [4, 3, 2, 1]], 'Travis Etienne': [[8, 6, 0, 0], [3, 2, 0, 0], [4, 4, 0, 0]], 'Puka Nacua': [[7, 7, 4, 0], [4, 4, 2, 0], null] };
  for (const [name, list] of Object.entries(want)) [[1, 14], [1, 6], [11, 14]].forEach(([from, to], i) => { const p = who(name) ?? index.players.find((x) => x.name?.startsWith(name) && x.pos === 'RB'); assert.ok(p, name); assert.deepEqual(of(p, { from, to }), list[i], `${name}, Weeks ${from}–${to}`); });
});
test('the minimum is half the regular-season weeks on show, rounded up, the same number as PPG', () => {
  assert.equal(shareLeast(index), index.ppgMinimum);
  for (const [from, to] of [[1, 1], [1, 4], [1, 6], [3, 7], [11, 14], [1, 14]]) assert.equal(shareLeast(index, { from, to }), indexForWeeks(index, from, to).ppgMinimum, `${from}–${to}`);
  assert.deepEqual([weeksIn(index, { from: 13, to: 16 }), shareLeast(index, { from: 13, to: 16 })], [2, 1], 'a playoff week isn’t one of them'); assert.equal(weeksIn(index, { from: 15, to: 16 }), 0);
  assert.equal(shareLeast(index, { from: 1, to: 14, least: 3 }), 3, 'an owner may choose another'); assert.equal(shareLeast(index, { weeks: new Set([9, 11, 12, 14]), size: 4 }), 2);
  assert.ok(has({ from: 1, to: 4 }) > 1000, 'a short stretch ranks players, where seven games ranked nobody'); assert.equal(has({ from: 1, to: 14 }), index.players.filter((p) => { const t = scoringSplit(p, index); return t && t.games >= 7; }).length, 'and the season’s own list is as it was');
});
test('small says how much there is to go on, and is never what decides who is ranked', () => {
  assert.equal(SMALL_SAMPLE, 7); assert.equal(STARTABLE_LEAST, 7, 'the Market lists keep theirs');
  const t = startableWeeks(who('Josh Allen'), index, { from: 1, to: 6 }); assert.deepEqual([t.games, t.few, t.small], [6, false, true]); const all = startableWeeks(who('Josh Allen'), index); assert.deepEqual([all.few, all.small], [false, false]);
  const part = startableWeeks(who('Josh Allen'), index, { from: 1, to: 14, least: 14 }); assert.deepEqual([part.few, part.small], [true, false]);
});
test('a week is the same thing whatever weeks are chosen, and two stretches add up to the whole', () => {
  let n = 0; for (const p of index.players) { const whole = scoringSplit(p, index); if (!whole) continue; const parts = [[1, 6], [7, 14]].map(([from, to]) => scoringSplit(p, index, { from, to })); n += 1; assert.deepEqual(parts.flatMap((t) => t?.weeks ?? []), whole.weeks, p.name); for (const k of ['boom', 'start', 'below', 'bust']) assert.equal(parts.reduce((a, t) => a + (t?.count[k] ?? 0), 0), whole.count[k], p.name); }
  assert.ok(n > 1500); const p = who('CeeDee Lamb'); for (const f of playedWeeks(p, index)) assert.equal(scoringSplit(p, index, { from: f.week, to: f.week }).weeks[0][1], categoryOf(f, p.pos, index));
});
test('a view from earlier in the season uses nothing later, and counts only its own weeks', () => {
  const at = indexBefore(index, 7); assert.equal(shareLeast(at), 3); assert.equal(shareLeast(at, { from: 1, to: 14 }), 3, 'weeks that hadn’t been played don’t raise the minimum'); const t = scoringSplit(at.byId.get(who('Josh Allen').id), at, { from: 1, to: 14 }); assert.deepEqual([t.games, t.weeks.at(-1)[0]], [6, 6]);
});
test('what UPS starters did follows the weeks too', () => {
  const some = usualSplit('WR', index, { from: 1, to: 6 }), rest = usualSplit('WR', index, { from: 7, to: 14 }), all = usualSplit('WR', index); assert.equal(some.games + rest.games, all.games); assert.equal(some.count.boom + rest.count.boom, all.count.boom); assert.equal(usualSplit('WR', index, { from: 15, to: 16 }), null);
});
