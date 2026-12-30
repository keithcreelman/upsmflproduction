// The plans an owner keeps (src/data/plans.js): named plans, undo, saved scenarios and what is refused. Made-up players only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { planBook, blankPlan, untouched, fromOlder, moveKey, touches, MOST_PLANS, MOST_SCENARIOS } from '../src/data/plans.js';
import { createStore } from '../src/core/store.js';

const storage = (kept = new Map()) => ({ kept, getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, String(v)); }, removeItem: (k) => { kept.delete(k); } });
const fresh = (kept) => createStore(storage(kept)), cut = { k: 'cut', id: '10' }, deal = { k: 'ext', id: '11', years: 2, first: 9000 };
const result = { items: [], room: [1000, 2000, 3000, 4000] };

test('plans: kept for one team and season, and still there on the next visit', () => {
  const kept = new Map(), a = planBook(fresh(kept), '0001', 2027); a.setMoves([cut, deal]);
  assert.deepEqual(planBook(fresh(kept), '0001', 2027).plan.moves, [cut, deal]);
  assert.deepEqual(planBook(fresh(kept), '0002', 2027).plan.moves, []); assert.deepEqual(planBook(fresh(kept), '0001', 2028).plan.moves, []);
  assert.equal(a.kept, true);
});
test('plans: a browser that refuses to keep them says so and still works', () => {
  const a = planBook(createStore({ getItem: () => null, setItem: () => { throw new Error('full'); }, removeItem: () => {} }), '0001', 2027);
  a.setMoves([cut]); assert.equal(a.kept, false); assert.deepEqual(a.plan.moves, [cut]);
});
test('plans: up to eight, each with its own moves; the last one deleted leaves an empty one', () => {
  const a = planBook(fresh(), '0001', 2027); a.setMoves([cut]); const copy = a.add(a.plan, 'Other'); assert.equal(copy.n, 'Other'); a.setMoves([deal]);
  assert.deepEqual(a.plans.map((p) => p.moves), [[cut], [deal]]); while (a.add()); assert.equal(a.plans.length, MOST_PLANS); assert.equal(a.add(), null);
  a.open(a.plans[0].id); a.rename('  First  '); assert.equal(a.plan.n, 'First'); a.rename(' '); assert.equal(a.plan.n, 'First');
  while (a.plans.length > 1) a.remove(); a.remove(); assert.equal(a.plans.length, 1); assert.deepEqual(a.plan.moves, []);
});
test('plans: every change can be undone and done again, a deleted plan too', () => {
  const a = planBook(fresh(), '0001', 2027); let told = 0; const off = a.watch(() => { told++; }); assert.equal(a.undo(), false);
  a.setMoves([cut]); a.add(a.plan, 'Two'); a.remove(); assert.equal(a.plans.length, 1); a.undo(); assert.equal(a.plan.n, 'Two'); a.undo(); a.undo(); assert.deepEqual(a.plan.moves, []); assert.equal(a.canUndo, false);
  a.redo(); assert.deepEqual(a.plan.moves, [cut]); a.setMoves([]); assert.equal(a.canRedo, false, 'a new change ends what could be done again');
  assert.ok(told > 6); const at = told; off(); a.setMoves([cut]); assert.equal(told, at);
});
test('plans: a saved scenario and its checks never change with the plan', () => {
  const a = planBook(fresh(), '0001', 2027), res = JSON.parse(JSON.stringify(result)); a.setMoves([cut]);
  const id = a.keep('Kept', { snap: { res, moves: [cut] }, txt: [], pk: [], at: 1 }); res.room[1] = 9; a.setMoves([deal]); a.check(id, { found: [], at: 2 });
  const s = a.saved[0]; assert.equal(s.snap.res.room[1], 2000); assert.deepEqual(s.snap.moves, [cut]); assert.equal(s.from, 'My plan'); assert.equal(a.checksOf(id).length, 1);
  a.forget(id); assert.equal(a.saved.length, 0); assert.equal(a.checksOf(id).length, 0); a.undo(); assert.equal(a.saved.length, 1); assert.equal(a.checksOf(id).length, 1);
  while (a.keep('More', { snap: { res: result, moves: [] }, txt: [], pk: [], at: 3 })); assert.equal(a.saved.length, MOST_SCENARIOS);
});
test('plans: anything that isn’t a move is dropped; what a move was worth when it was added stays', () => {
  const trade = { k: 'trade', tid: 't', fid: '0002', out: ['10'], in: ['20'], po: ['2027-2-0001'], pi: [], cs: 1000, cg: 0 }, kept = { ...cut, n: 'Player 10', was: [0, 5000, 0, 0] };
  const a = planBook(fresh(), '0001', 2027), bad = [null, 'junk', { k: 'send', id: '1' }, { k: 'cut', id: 'x' }, { k: 'ext', id: '1', years: 3 }, { k: 'mym', id: '1', years: 1 }, { k: 'rs', id: '1', to: [1.5, 2] }, { ...trade, fid: 'all' }, { ...trade, cs: -1 }];
  a.setMoves([kept, trade, ...bad]); assert.deepEqual(a.plan.moves, [kept, trade]);
});
test('plans: moves from the earlier one-plan page are carried over once', () => {
  const older = [{ id: '10', kind: 'cut' }, { id: '11', kind: 'extend', years: 2, first: 9000 }, { id: '12', kind: 'restructure', to: [5000, 7000] }, { id: '13', kind: 'tag' }, 'junk', { id: '14', kind: 'send' }];
  const store = fresh(); store.set('plan.0001.2027', older); const a = planBook(store, '0001', 2027);
  assert.deepEqual(a.plan.moves, [cut, deal, { k: 'rs', id: '12', to: [5000, 7000] }, { k: 'tag', id: '13' }]); assert.deepEqual(fromOlder(null), []);
});
test('plans: a part from a later version of these pages is carried whole, and never quietly', () => {
  const kept = new Map(), store = fresh(kept), later = { v: 2, groups: [{ n: 'Quarterbacks', most: 60500 }] }, first = planBook(store, '0001', 2027); first.setMoves([cut]);
  const key = [...kept.keys()].find((k) => k.includes('plans.0001.2027')), write = (fn) => { const all = JSON.parse(kept.get(key)), book = all.list ? all : all.v?.list ? all.v : all.value; fn(book.list[0]); kept.set(key, JSON.stringify(all)); };
  write((p) => { p.auction = later; }); let a = planBook(fresh(kept), '0001', 2027); assert.deepEqual(a.plan.auction, later); assert.deepEqual(a.lost, []);
  a.setMoves([deal]); a.undo(); a.redo(); a.rename('Mine'); assert.deepEqual(a.add(a.plan, 'Copy').auction, later); assert.deepEqual(planBook(fresh(kept), '0001', 2027).plans.map((p) => p.auction), [later, later]);
  assert.equal(untouched({ ...blankPlan(), auction: later }), false, 'a plan that holds only that part isn’t an empty one');
  // without a version, or far too large, it isn't one; one that was is named when it can't be kept
  write((p) => { p.junk = { a: 1 }; p.words = 'x'; p.huge = { v: 1, t: 'x'.repeat(30000) }; }); a = planBook(fresh(kept), '0001', 2027); assert.deepEqual(Object.keys(a.plans[0]).filter((k) => ['junk', 'words', 'huge'].includes(k)), []); assert.match(a.lost.join(' '), /1 part couldn’t be kept/);
});
test('moves: the same request reads the same however it was kept, and a trade touches everyone in it', () => {
  assert.equal(moveKey({ ...cut, n: 'x', was: [1] }), moveKey(cut)); assert.notEqual(moveKey(deal), moveKey({ ...deal, first: 8000 }));
  const t = { k: 'trade', fid: '0002', out: ['1', '2'], in: ['3'], po: [], pi: [], cs: 0, cg: 0 }; assert.equal(moveKey(t), moveKey({ ...t, out: ['2', '1'], tid: 'z' })); assert.ok(touches(t, '3')); assert.ok(!touches(t, '4')); assert.ok(touches(cut, '10'));
});
