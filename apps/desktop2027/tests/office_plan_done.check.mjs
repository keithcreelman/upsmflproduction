// A planned step is marked done only when the same thing is on the league's record for this team, after it was planned.
import test from 'node:test';
import assert from 'node:assert/strict';
import { doneFinder } from '../src/data/plan_done.js';
const ME = '0008', AT = 1_798_000_000, planned = { since: (AT - 100) * 1000 }, before = { since: (AT + 100) * 1000 };
const row = (kind, more) => ({ at: AT, kind, franchiseId: ME, partnerId: null, added: [], removed: [], ...more });
const find = (moves, log = []) => doneFinder({ franchiseId: ME, moves, log });
test('a cut: dropped by this team, and not back since', () => {
  const drop = row('freeAgent', { removed: ['p1'] }), f = find([drop]);
  assert.deepEqual(f({ k: 'cut', id: '1', ...planned }), { at: AT }); assert.deepEqual(f({ k: 'cut', id: '1' }), { at: AT }, 'planned before the day was kept');
  assert.equal(f({ k: 'cut', id: '1', ...before }), null); assert.equal(f({ k: 'cut', id: '2', ...planned }), null);
  assert.equal(find([drop, row('blindBid', { at: AT + 5, added: ['p1'] })])({ k: 'cut', id: '1' }), null, 'he came back: the plan is about a later cut');
  assert.equal(find([row('ir', { removed: ['p1'] })])({ k: 'cut', id: '1', ...planned }), null); assert.equal(find([{ ...drop, franchiseId: '0003' }])({ k: 'cut', id: '1', ...planned }), null);
  assert.equal(find(null)({ k: 'cut', id: '1' }), null, 'no list of moves, nothing is said');
});
test('contract moves: the same kind and the same terms, and not taken back', () => {
  const log = (kind, was, now, more = {}) => ({ at: AT, team: ME, player: '1', kind, void: false, was: { years: was }, now: { years: now }, ...more }), f = (r) => find([], [r]);
  assert.ok(f(log('extension', [10], [10, 20, 20]))({ k: 'ext', id: '1', years: 2, ...planned })); assert.equal(f(log('extension', [10], [10, 20]))({ k: 'ext', id: '1', years: 2, ...planned }), null, 'one year is not the two that were planned');
  assert.equal(f(log('extension', [10], [10, 20]))({ k: 'ext', id: '1', years: 1 }), null, 'without the day it can’t be told from an earlier one');
  assert.ok(f(log('restructure', [1, 9], [4, 6]))({ k: 'rs', id: '1', to: [4, 6], ...planned })); assert.equal(f(log('restructure', [1, 9], [5, 5]))({ k: 'rs', id: '1', to: [4, 6], ...planned }), null);
  assert.ok(f(log('tag', [1], [30]))({ k: 'tag', id: '1', ...planned })); assert.equal(f(log('tag', [1], [30], { void: true }))({ k: 'tag', id: '1', ...planned }), null); assert.equal(f(log('tag', [1], [30]))({ k: 'opt', id: '1', ...planned }), null);
});
test('a trade: the same partner, players, picks and salary, whichever side MFL lists first', () => {
  const move = { k: 'trade', fid: '0003', out: ['1'], in: ['2'], po: ['2027-2-0008'], pi: [], cs: 5000, cg: 0, ...planned };
  const sent = row('trade', { partnerId: '0003', removed: ['p1', 'f2027-2-0008', 'm5000'], added: ['p2'] }), turned = { ...sent, franchiseId: '0003', partnerId: ME, removed: sent.added, added: sent.removed };
  for (const r of [sent, turned]) assert.deepEqual(find([r])(move), { at: AT });
  assert.equal(find([{ ...sent, removed: ['p1'] }])(move), null); assert.equal(find([{ ...sent, removed: ['p1', 'f2027-3-0008', 'm5000'] }])(move), null, 'another pick'); assert.equal(find([{ ...sent, partnerId: '0004' }])(move), null); assert.equal(find([sent])({ ...move, since: undefined }), null);
});
