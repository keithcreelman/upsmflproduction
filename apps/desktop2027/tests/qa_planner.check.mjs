// Independent planner cases, written from docs/league_context_v1.md before the code was looked at: moves that are each legal alone but break a limit in the
// order they are made, and saved plans under undo, redo and two open tabs. planner_golden, planner_combos and planner_stale cover the rest.
// { todo } marks a known defect: the case is right and the planner fails it. Take the mark off when it is fixed. See section_reviews/12_qa/QA_REPORT.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { deal, ROOKIE, run, at, MINE, OTHER, dice } from './lib/planner_world.mjs';
import { planBook } from '../src/data/plans.js';
import { createStore } from '../src/core/store.js';

const DEC = at('2027-01-03T09:00:00-05:00'), WIN = { win: [['mym', DEC, null], ['extend', DEC, null]] }, LOADED = { ld: 1 };
const cut = (id, when = 'end') => ({ k: 'cut', id, at: when }), ext = (id, years, first) => ({ k: 'ext', id, years, ...(first ? { first } : {}) }), up = (id) => ({ k: 'up', id }), rs = (id, ...to) => ({ k: 'rs', id, to }), tag = (id) => ({ k: 'tag', id });
const swap = (out, get) => ({ k: 'trade', tid: 't', fid: OTHER, out, in: get, po: [], pi: [], cs: 0, cg: 0 });
const squad = (n, y, o = {}, p = {}) => Array.from({ length: n }, (_, i) => [String(100 + i), deal(y, o), p]);
const ending = (id) => [id, deal([5000], { cs: 'Vet-WW', mym: 1, e1: 15000, e2: 25000, tg: { p: 18000, al: 0, s: 'offense' } }), WIN];
const taxi = (id) => [id, deal([2000, 2000], ROOKIE), { st: 'TAXI_SQUAD', pos: 'LB' }];
const three = [3000, 2000, 2500], flat = deal([10000, 10000, 10000]);
const all = (r) => assert.ok(r.items.every((i) => i.ok), r.items.map((i) => i.why).join('; ')), stops = (r, re) => r.stop.some((t) => re.test(t));

// ---------- the five loaded contracts, §C2 "Enforcement timing": refused at signing when five are already on the roster; a trade gets 24 hours ----------
test('Five loaded: the sixth is refused, a flat one is not, and one on injured reserve counts', () => {
  assert.ok(stops(run([...squad(5, three, LOADED), ['1', flat]], [rs('1', 8000, 12000)]), /6 loaded/));
  assert.ok(!stops(run([...squad(5, [3000, 2000], LOADED), ending('1')], [ext('1', 2)]), /loaded/), 'two equal years are not loaded');
  assert.ok(stops(run([...squad(4, [3000, 2000], LOADED), ['8', deal([3000, 2000], LOADED), { st: 'INJURED_RESERVE' }], ending('1')], [ext('1', 2, 20000)]), /6 loaded/));
});
test('Five loaded: cutting or trading one away first opens the spot', () => {
  const r = run([...squad(5, [3000, 2000], LOADED), ending('1')], [cut('100', 'now'), ext('1', 2, 20000)]); all(r); assert.ok(!stops(r, /loaded/), r.stop.join());
  const t = run([...squad(5, three, LOADED), ['1', flat], ['2', deal([5000, 5000]), { fid: OTHER }]], [swap(['100'], ['2']), rs('1', 8000, 12000)]); all(t); assert.ok(!stops(t, /loaded/), t.stop.join());
});
test('Five loaded: a trade that brings the sixth is a 24-hour warning, not a refusal', () => {
  const r = run([...squad(5, three, LOADED), ['2', deal([5000, 5000])], ['3', deal(three, LOADED), { fid: OTHER }]], [swap(['2'], ['3'])]); all(r); assert.ok(!stops(r, /loaded/)); assert.ok(r.warn.some((t) => /24 hours/.test(t)));
});
const ORDER = 'defect P1: loaded contracts are counted at the end, not when each one is signed';
test('Loaded in order: signing the sixth and cutting one afterward is still refused at the signing', { todo: ORDER }, () => {
  const r = run([...squad(5, [3000, 2000], LOADED), ending('1')], [ext('1', 2, 20000), cut('100', 'now')]); all(r); assert.ok(stops(r, /loaded/), 'five are on the roster when it is signed');
});
test('Loaded in order: a restructure to a sixth, then a trade that sends one away, is refused at the restructure', { todo: ORDER }, () => {
  const r = run([...squad(5, three, LOADED), ['1', flat], ['2', deal([5000, 5000]), { fid: OTHER }]], [rs('1', 8000, 12000), swap(['100'], ['2'])]); all(r); assert.ok(stops(r, /loaded/));
});
test('Loaded in order: a trade brings the fifth, then an own restructure makes a sixth: that one is refused, there are no 24 hours', { todo: ORDER }, () => {
  const r = run([...squad(4, three, LOADED), ['1', flat], ['2', deal([5000, 5000])], ['3', deal(three, LOADED), { fid: OTHER }]], [swap(['2'], ['3']), rs('1', 8000, 12000)]); all(r); assert.ok(stops(r, /loaded/), JSON.stringify(r.warn));
});

// ---------- 27 to 30 active players in season, §B1: MFL blocks the drop below 27 and the add over 30 at the moment it is made ----------
test('Roster in order: in season 26 and 31 are named when the plan ends there; after the season neither limit applies', () => {
  const people = [taxi('1'), taxi('2')];
  assert.ok(stops(run(people, [cut('901', 'now'), cut('902', 'now')]), /26 on the active roster/)); assert.ok(stops(run(people, [up('1')], { filler: 30 }), /31 on the active roster/));
  assert.ok(!stops(run(people, [cut('901', 'now')]), /active roster/), '27 is allowed'); assert.ok(!stops(run(people, [up('1'), up('2')]), /active roster/), '30 is allowed');
  assert.ok(!stops(run(squad(3, [3000, 3000]), [cut('100'), cut('101')], { filler: 24 }), /26|25/), 'cut after the season');
});
const ROSTER = 'defect P2: active players are counted at the end, not after each move';
test('Roster in order: two cuts to 26 and then a call-up: MFL blocks the second cut', { todo: ROSTER }, () => {
  const r = run([taxi('1'), taxi('2')], [cut('901', 'now'), cut('902', 'now'), up('1')]); all(r); assert.ok(stops(r, /26|active roster/), 'the owner has to call up first');
});
test('Roster in order: a call-up to 31 and then a cut: MFL blocks the call-up', { todo: ROSTER }, () => {
  const r = run([taxi('1'), taxi('2')], [up('1'), cut('901', 'now')], { filler: 30 }); all(r); assert.ok(stops(r, /31|active roster/), 'the owner has to cut first');
});
test('Roster in order: the same moves the right way round pass', () => {
  for (const [moves, filler] of [[[cut('901', 'now'), up('1'), cut('902', 'now')], 28], [[cut('901', 'now'), up('1')], 30]]) { const r = run([taxi('1'), taxi('2')], moves, { filler }); all(r); assert.ok(!stops(r, /active roster/), r.stop.join()); }
});

// ---------- moves that can't both stand ----------
test('Conflicts: one player, two ways to keep him: only the first counts, whichever it is; one tag a side', () => {
  for (const [a, b] of [[ext('1', 1), tag('1')], [tag('1'), ext('1', 2)], [cut('1', 'now'), ext('1', 1)], [cut('1', 'now'), tag('1')]]) {
    const r = run([ending('1')], [a, b]); assert.equal(r.items[0].ok, true, r.items[0].why); assert.equal(r.items[1].ok, false, JSON.stringify([a, b])); assert.ok(r.items[1].why, 'and it says why');
  }
  assert.ok(stops(run([ending('1'), ending('2')], [tag('1'), tag('2')]), /2 offense tags/));
  const gone = run([['1', deal([5000, 5000, 5000])], ['2', deal([5000, 5000]), { fid: OTHER }]], [swap(['1'], ['2']), rs('1', 4000, 6000)]); assert.equal(gone.items[0].ok, true, gone.items[0].why); assert.equal(gone.items[1].ok, false, 'a player traded away can’t be restructured');
});

// ---------- saved plans ----------
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), get raw() { return m; } }; };
test('Undo and redo: 400 random changes to several plans; going all the way back and forward again changes nothing', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const d = dice(seed), book = planBook(createStore(memory()), MINE, 2100 + seed), seen = [], now = () => JSON.stringify([book.plans, book.saved]);
    for (let i = 0; i < 20; i++) {
      const before = now(), kind = d.pick(['moves', 'moves', 'add', 'copy', 'rename', 'remove', 'keep', 'forget', 'open']);
      if (kind === 'open') { book.open(d.pick(book.plans).id); assert.equal(now(), before); continue; }
      if (kind === 'moves') book.setMoves([cut(String(d.int(1, 9)))]); if (kind === 'add') book.add(); if (kind === 'copy') book.add(book.plan, 'Copy ' + i); if (kind === 'rename') book.rename('Name ' + i); if (kind === 'remove') book.remove();
      if (kind === 'keep') book.keep('S' + i, { snap: { team: {} }, txt: 't', pk: {}, at: 1 }); if (kind === 'forget') book.forget(book.saved[0]?.id);
      if (now() !== before) { seen.push(before); book.undo(); assert.equal(now(), before, `seed ${seed} ${kind}`); book.redo(); }
    }
    const end = now(); let steps = 0; while (book.undo()) steps++; assert.equal(now(), seen[0] ?? end); while (book.redo()) steps--; assert.equal(steps, 0); assert.equal(now(), end);
  }
});
test('Undo keeps a saved scenario’s copy as it was, whatever the plan does later', () => {
  const book = planBook(createStore(memory()), MINE, 2090), snap = { team: { 1: { y: [1000] } } }; book.setMoves([cut('1')]); book.keep('Before', { snap, txt: 'x', pk: {}, at: 1 }); snap.team[1].y[0] = 9; book.setMoves([]); book.rename('Other');
  assert.equal(book.saved[0].snap.team[1].y[0], 1000); assert.equal(book.saved[0].n, 'Before'); book.undo(); book.undo(); assert.equal(book.saved.length, 1); assert.deepEqual(book.plan.moves, [cut('1')]); book.undo(); assert.equal(book.saved.length, 0);
});
test('Two tabs: a plan made in one tab is still there after the other tab changes something', { todo: 'defect P3: each tab writes back the whole list it read when it opened' }, async () => {
  const disk = memory(), other = await import('../src/data/plans.js?second-tab'), a = planBook(createStore(disk), MINE, 2091), b = other.planBook(createStore(disk), MINE, 2091);
  a.add(null, 'Made in tab one'); a.setMoves([cut('1')]); b.setMoves([cut('2')]);
  assert.match([...disk.raw.values()].join(), /Made in tab one/, 'the second tab wrote over it, and nothing said so');
});
test('Plans are kept apart by team and by season', () => {
  const store = createStore(memory()); planBook(store, MINE, 2092).setMoves([cut('1')]); assert.deepEqual(planBook(store, OTHER, 2092).plan.moves, []); assert.deepEqual(planBook(store, MINE, 2093).plan.moves, []);
});
