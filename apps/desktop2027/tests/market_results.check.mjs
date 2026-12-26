// Results: runs, the drop that went with a win and its penalty, and the only reason a lost bid can be given.
import test from 'node:test';
import assert from 'node:assert/strict';
import { runsOf, dropCharge, notWon, salaryWhenAdded } from '../src/data/market_results.js';
const at = Date.parse('2026-12-17T14:00:00Z') / 1000, win = (removed, more = {}) => ({ kind: 'blindBid', at, franchiseId: '0008', added: ['p1'], removed, amount: 4000, ...more }), charge = (playerId, amount, date = '2026-12-17') => ({ kind: 'Cut Penalty', playerId, amount, date });
test('runs: one a time, counted, newest first', () => { assert.deepEqual(runsOf([win([]), win([]), win([], { at: at - 86400 }), win([], { kind: 'freeAgent', at: at + 9 })]), [{ at, won: 2 }, { at: at - 86400, won: 1 }]); });
test('a drop’s penalty is only ever the league’s own entry for that drop', () => {
  const ask = (row, charges) => dropCharge(row, { charges, season: 2027, nameOf: (id) => `N${id}` }), list = (rows, unpriced = []) => ({ rows, unpriced });
  assert.deepEqual(ask(win([]), null), { state: 'none' }); assert.deepEqual(ask(win(['p5']), null), { state: 'unknown' }, 'no list to look in'); assert.deepEqual(ask(win(['p5']), list([charge('5', 3000)])), { state: 'charged', season: 2027, amount: 3000 });
  assert.deepEqual(ask(win(['p5']), list([])), { state: 'unknown' }, 'no entry is never no penalty'); assert.deepEqual(ask(win(['p5']), list([charge('5', 3000, '2026-10-01')])), { state: 'unknown' }, 'an earlier drop of the same player'); assert.deepEqual(ask(win(['p5']), list([charge('5', 0)])), { state: 'charged', season: 2027, amount: 0 }, 'a recorded zero is a price');
  assert.deepEqual(ask(win(['p5']), list([], ['N5'])), { state: 'unpriced', season: 2027 }); assert.deepEqual(ask(win(['p5', 'p6']), list([charge('5', 3000)])), { state: 'unknown' }, 'part of a price is no price'); assert.deepEqual(ask(win(['p5']), list([charge('5', 1000), charge('5', 2000)])), { state: 'unknown' }, 'two entries for one drop'); assert.deepEqual(ask(win(['p5']), list([charge('5', null)])), { state: 'unknown' });
});
test('why a bid lost: only a win higher in the same group says so', () => {
  const p = (add, won) => ({ add, amount: 1000, drop: '', won }), past = [{ run: at, groups: [{ group: 1, state: 'won', picks: [p('a', false), p('b', true), p('c', false)] }, { group: 2, state: 'not', picks: [p('d', false)] }, { group: 3, state: 'unknown', picks: [p('e', false)] }] }];
  assert.deepEqual(notWon(past).map((x) => [x.group, x.add, x.why]), [[1, 'a', 'unknown'], [1, 'c', 'inferred'], [2, 'd', 'unknown']]);
});
test('a dropped player’s salary: only from the bid or add that brought him to this team this season', () => {
  const row = (kind, back, franchiseId, amount = null, more = {}) => ({ kind, at: at - back, franchiseId, added: ['p5'], removed: [], amount, ...more }), ask = (...rows) => salaryWhenAdded(rows, '5', '0008', at);
  assert.deepEqual(ask(row('blindBid', 90, '0008', 4000)), { amount: 4000 }); assert.deepEqual(ask(row('freeAgent', 90, '0008')), { least: true }); assert.equal(ask(), null, 'here since before the season'); assert.equal(ask(row('blindBid', 90, '0010', 4000)), null, 'another team’s win');
  assert.equal(ask(row('blindBid', 90, '0008', 4000), row('trade', 50, '0008')), null, 'he left and came back in a trade'); assert.equal(ask(row('blindBid', 90, '0008', 4000), row('trade', 50, '0010', null, { added: [], removed: ['p5'] })), null); assert.equal(ask(row('blindBid', 90, '0008')), null, 'a bid with no amount'); assert.equal(ask(row('blindBid', -90, '0008', 9000)), null, 'a later bid');
  assert.deepEqual(ask(row('blindBid', 900, '0008', 9000), row('blindBid', 90, '0008', 2000)), { amount: 2000 }, 'the latest one'); assert.equal(salaryWhenAdded(null, '5', '0008', at), null);
});
