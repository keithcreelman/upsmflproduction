// A bid plan: drafts beside what MFL has, how the groups can end, the rules, and past bids. Amounts are added up here by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { planOf, openDrafts, nextGroup, waysToEnd, planChecks } from '../src/data/bid_plan.js';
import { keepBids, pastBids } from '../src/data/bid_history.js';

const p = (add, amount, drop = '') => ({ add, amount, drop }), at = { room: 19000, active: 29, relief: (id) => ({ d1: 6000, d2: 1000 })[id] ?? null }, money = (n) => `$${n.toLocaleString('en-US')}`;
const g1 = { group: 1, picks: [p('a', 2000), p('b', 1000)] }, g2 = { group: 2, picks: [p('c', 3000, 'd1'), p('d', 1000, 'd1')] };
test('drafts beside MFL: sent as is, changed, new, and changed on MFL meanwhile', () => {
  const plan = planOf([g1], { 1: { picks: [p('b', 1000)], base: g1.picks }, 2: { picks: g2.picks, base: [] } }); assert.deepEqual(plan.map((g) => [g.group, g.state, g.moved]), [[1, 'changed', false], [2, 'draft', false]]);
  assert.deepEqual(planOf([g1], { 1: { picks: g1.picks, base: [] } }).map((g) => g.state), ['submitted'], 'MFL has it now'); assert.deepEqual(openDrafts([g1], { 1: { picks: g1.picks, base: [] } }), {});
  assert.equal(planOf([{ group: 1, picks: [p('a', 7000)] }], { 1: { picks: [p('a', 5000)], base: g1.picks } })[0].moved, true); assert.equal(planOf([], { 1: { picks: [p('a', 5000)], base: g1.picks } })[0].moved, true, 'the group is gone from MFL');
  assert.deepEqual(planOf([g1], { 1: { picks: [], base: g1.picks } }).map((g) => [g.state, g.picks.length]), [['changed', 0]], 'a cancellation waits to be sent too'); assert.deepEqual([nextGroup(plan, 8), nextGroup([], 8), nextGroup(plan, 2)], [3, 1, null]);
});
test('ways it can end: the approved example, added up by hand', () => {
  const { rows } = waysToEnd([g1, g2], at), row = (kind, group) => rows.find((r) => r.kind === kind && r.group === group), of = (r) => [r.players, r.room];
  assert.deepEqual(of(row('none')), [[29, 29], [19000, 19000]]); assert.deepEqual(of(row('one', 1)), [[30, 30], [17000, 18000]]); assert.deepEqual(of(row('one', 2)), [[29, 29], [22000, 24000]], '$19,000 + $6,000 freed, less $3,000 or $1,000');
  assert.deepEqual(of(row('all')), [[30, 30], [20000, 23000]]); assert.deepEqual(of(row('first')), [[30, 30], [20000, 20000]]);
  const blind = waysToEnd([{ group: 1, picks: [p('a', 1000, 'zz')] }], at).rows; assert.equal(blind[1].room, null, 'an unknown salary leaves the room unknown'); assert.deepEqual(blind[0].room, [19000, 19000]);
  // one drop for two groups: both can't win, so there is no "both" row and no "first choices" row
  const shared = waysToEnd([{ group: 1, picks: [p('a', 1000, 'd1')] }, { group: 2, picks: [p('c', 1000, 'd1')] }], at).rows; assert.deepEqual(shared.map((r) => r.kind), ['none', 'one', 'one']);
  const wide = Array.from({ length: 8 }, (_, i) => ({ group: i + 1, picks: Array.from({ length: 6 }, (_, k) => p(`${i}-${k}`, 1000)) })); assert.equal(waysToEnd(wide, at).many, true);
});
test('checks: a total over the cap warns and never stops, one bid over it stops, and what can’t be read says so', () => {
  const ask = (groups, more = {}) => planChecks(groups, { at, limits: { least: 1000, step: 1000 }, roster: new Set(['d1', 'd2']), most: { hold: 30 }, name: (x) => x, money, window: 'bbid', ...more }), st = (list, id) => list.find((c) => c.id === id)?.state;
  const fine = ask([g1, g2]); assert.deepEqual(['window', 'drop', 'amount', 'twice', 'room', 'together', 'roster', 'locks'].map((id) => st(fine, id)), ['ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'unknown']);
  const heavy = ask([{ group: 1, picks: [p('a', 12000)] }, { group: 2, picks: [p('c', 10000)] }]); assert.equal(st(heavy, 'room'), 'ok'); assert.equal(st(heavy, 'together'), 'warn'); assert.match(heavy.find((c) => c.id === 'together').text, /\$3,000 more than your cap room/); assert.equal(st(heavy, 'roster'), 'warn');
  assert.equal(heavy.some((c) => c.state === 'stop'), false, 'MFL decides that at the run'); assert.equal(st(ask([{ group: 1, picks: [p('a', 20000)] }]), 'room'), 'stop'); assert.equal(st(ask([{ group: 1, picks: [p('a', 1500)] }]), 'amount'), 'stop');
  assert.equal(st(ask([{ group: 1, picks: [p('a', 1000, 'gone')] }]), 'drop'), 'stop'); assert.equal(st(ask([g1], { at: { ...at, room: null } }), 'room'), 'unknown'); assert.equal(st(ask([g1], { window: null }), 'window'), 'unknown'); assert.equal(st(ask([g1], { window: 'fcfs' }), 'window'), 'stop'); assert.deepEqual(ask([]), []);
});
test('past bids: won only when MFL shows the award, not won only when the moves reach past the run, and never a reason', () => {
  const run = 1000000, list = keepBids([], { run, seen: run - 500, groups: [g1, g2, { group: 3, picks: [] }] }), award = { kind: 'blindBid', franchiseId: '0008', at: run + 60, added: ['pb'], removed: [], amount: 1000 };
  const see = (moves, through, now = run + 9999) => pastBids(list, { moves, franchiseId: '0008', now, through }).flatMap((x) => x.groups.map((g) => g.state)); assert.equal(list[0].groups.length, 2);
  assert.deepEqual(see([award], run + 7200), ['won', 'not']); assert.deepEqual(see([award], run + 10), ['won', 'unknown'], 'the moves on hand stop too soon'); assert.deepEqual(see(null, null), ['unknown', 'unknown']); assert.deepEqual(see([], run + 7200, run - 1), [], 'the run hasn’t come');
  assert.deepEqual(see([{ ...award, franchiseId: '0002' }], run + 7200), ['not', 'not'], 'someone else’s award'); assert.deepEqual(see([{ ...award, at: run + 90000 }], run + 99999), ['not', 'not'], 'a later run');
  const again = keepBids(list, { run, seen: run - 100, groups: [g1] }); assert.deepEqual([again.length, again[0].groups.length], [1, 1], 'one entry a run'); assert.deepEqual(keepBids(again, { run, seen: run - 50, groups: [] }), []);
  let long = []; for (let i = 0; i < 90; i++) long = keepBids(long, { run: i, seen: i, groups: [g1] }); assert.deepEqual([long.length, long[0].run], [80, 89]);
});
