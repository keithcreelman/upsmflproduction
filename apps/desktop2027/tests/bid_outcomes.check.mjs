// What bids can do to a team. Every expected number is worked out by hand from the league's bid rules (docs/league_context_v1.md §A4): one win a group at
// most, the bid is this season's salary, a drop happens once.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bidRange, chosenResult, sharedDrops, resultOf } from '../src/data/bid_outcomes.js';

const g = (group, ...picks) => ({ group, picks: picks.map(([add, amount, drop = '']) => ({ add, amount, drop })) });
// dropping x frees 5,000; y frees 1,000; z costs 2,000 more than it frees; q isn't known
const at = { room: 20000, active: 28, relief: (id) => ({ x: 5000, y: 1000, z: -2000 })[id] ?? null };
const short = (r) => [r.room, r.players, r.wins.map((w) => w.add)];

test('one group: a win costs the bid, a drop’s relief comes only with its own bid, and nobody may win at all', () => {
  const r = bidRange([g(1, ['a', 9000], ['b', 3000, 'x'], ['c', 2000, 'z'])], at);
  assert.deepEqual(short(r.lowest), [11000, 29, ['a']], '20,000 less 9,000'); assert.deepEqual(short(r.highest), [22000, 28, ['b']], '20,000 less 3,000 plus 5,000: more room than now');
  assert.deepEqual(short(bidRange([g(1, ['a', 9000])], at).highest), [20000, 28, []], 'no win leaves things as they are'); assert.deepEqual(short(bidRange([], at).lowest), [20000, 28, []]);
});
test('several groups: one from each at most, and it can go past the cap room', () => {
  const r = bidRange([g(1, ['a', 9000], ['b', 8000]), g(2, ['c', 7000], ['d', 6000]), g(3, ['e', 5000])], at);
  assert.deepEqual(short(r.lowest), [-1000, 31, ['a', 'c', 'e']]); assert.equal(r.lowest.amount, 21000); assert.equal(r.most.players, 31, '28 and three wins with no drop');
});
test('the same drop in two groups goes through once: what it frees is counted once and the other bid falls away', () => {
  const groups = [g(1, ['a', 3000, 'x']), g(2, ['b', 4000, 'x'])], r = bidRange(groups, at);
  assert.deepEqual(short(r.highest), [22000, 28, ['a']]); assert.deepEqual(short(r.lowest), [20000, 28, []], 'both bids free more than they cost, so no win is the lowest'); assert.equal(r.most.players, 28);
  assert.deepEqual(sharedDrops(groups), [{ id: 'x', bids: [{ add: 'a', group: 1 }, { add: 'b', group: 2 }] }]); assert.deepEqual(sharedDrops([g(1, ['a', 1000, 'x'], ['b', 1000, 'x'])]), [], 'inside one group only one bid can win anyway');
});
test('the same player in two groups is won once', () => {
  const r = bidRange([g(1, ['a', 9000]), g(2, ['a', 6000], ['b', 1000])], at); assert.deepEqual(short(r.lowest), [10000, 30, ['a', 'b']], '9,000 and 1,000, never 15,000');
});
test('groups linked only through a third are still worked out together', () => {
  const r = bidRange([g(1, ['a', 6000, 'y']), g(2, ['b', 6000, 'x']), g(3, ['a', 2000, 'x'])], at);
  // a from group 1 (6,000 less 1,000) and b (6,000 less 5,000) cost 6,000; a from group 3 rules both out
  assert.deepEqual(short(r.lowest), [14000, 28, ['a', 'b']]); assert.deepEqual(short(r.highest), [23000, 28, ['a']], 'group 3 alone: 2,000 less 5,000');
});
test('anything not known stays unknown, never zero', () => {
  assert.deepEqual(bidRange([g(1, ['a', 1000, 'q'])], at), { ok: false, reason: 'room' }); assert.deepEqual(bidRange([g(1, ['a', 1000])], { ...at, room: null }), { ok: false, reason: 'room' });
  assert.equal(resultOf([{ add: 'a', amount: 1000, drop: 'q', group: 1 }], at).room, null);
  const many = Array.from({ length: 8 }, (_, i) => g(i + 1, ...Array.from({ length: 9 }, (_, j) => [`p${i}-${j}`, 1000, 'x']))); assert.deepEqual(bidRange(many, at), { ok: false, reason: 'many' });
});
test('eight full groups that don’t touch each other are worked out exactly', () => {
  const groups = Array.from({ length: 8 }, (_, i) => g(i + 1, ...Array.from({ length: 20 }, (_, j) => [`p${i}-${j}`, 1000 * (j + 1)]))); assert.deepEqual([bidRange(groups, { ...at, room: 300000 }).lowest.room, bidRange(groups, at).most.players], [140000, 36]);
});
test('a result picked by the owner, and the two that can’t happen', () => {
  const groups = [g(1, ['a', 3000, 'x'], ['b', 1000]), g(2, ['b', 4000, 'x'])]; assert.deepEqual(short(chosenResult(groups, { 1: 'a' }, at)), [22000, 28, ['a']]);
  assert.deepEqual(chosenResult(groups, { 1: 'a', 2: 'b' }, at).clash, { kind: 'drop', id: 'x' }); assert.deepEqual(chosenResult(groups, { 1: 'b', 2: 'b' }, at).clash, { kind: 'add', id: 'b' });
});
