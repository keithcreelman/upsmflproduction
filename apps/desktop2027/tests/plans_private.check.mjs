// Whose plans a browser shows, and two tabs of one browser. The rule: plans belong to the person signed in (tests A1, A3) and no tab may lose what the
// other made (P3). See section_reviews/12_qa/QA_REPORT.md. Made-up teams only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/core/store.js';
import { setWhose, whoseChanged, whose, placeFor } from '../src/core/whose.js';
import { planBook, MOST_PLANS } from '../src/data/plans.js';
import { dice } from './lib/planner_world.mjs';

const MINE = '0001', OTHER = '0002', cut = (id) => ({ k: 'cut', id }), disk = () => { const m = new Map(); return { raw: m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } }; };
const as = (who, run) => { let now = who; setWhose(() => now); try { return run((next) => { now = next; whoseChanged(); }); } finally { setWhose(null); } };
const names = (b) => b.plans.map((p) => p.n), snap = { snap: { team: {} }, txt: 't', pk: [], at: 1 };

test('whose: a copy with no sign-in keeps plans by team, as it always has', () => {
  setWhose(null); const d = disk(), b = planBook(createStore(d), MINE, 2101); b.setMoves([cut('1')]);
  assert.equal(whose(), null); assert.equal(b.away, false); assert.equal(b.kept, true); assert.deepEqual([...d.raw.keys()], ['ups2.f0.plans.0001.2101']);
});
test('whose: plans saved before are the team’s own owner’s, and nobody else ever sees or changes them', () => {
  const d = disk(), store = createStore(d); setWhose(null); const old = planBook(store, MINE, 2102); old.rename('Secret rebuild'); old.keep('Secret scenario', snap); const before = d.raw.get('ups2.f0.plans.0001.2102');
  as(OTHER, (turn) => {
    const theirs = planBook(store, MINE, 2102); assert.deepEqual([names(theirs), theirs.saved.length, theirs.kept], [['My plan'], 0, true]);
    theirs.setMoves([cut('9')]); theirs.rename('Their idea'); assert.equal(d.raw.get('ups2.f0.plans.0001.2102'), before, 'not one character changed');
    turn(''); assert.deepEqual(names(planBook(store, MINE, 2102)), ['My plan'], 'signed out: neither person’s');
    turn(MINE); const own = planBook(store, MINE, 2102); assert.deepEqual([names(own), own.saved.map((s) => s.n)], [['Secret rebuild'], ['Secret scenario']]);
    turn(OTHER); assert.deepEqual(names(planBook(store, MINE, 2102)), ['Their idea'], 'and theirs are still theirs');
  });
});
test('whose: while nobody is signed in nothing is written to the browser, it says it won’t be kept, and the next person doesn’t get it', () => {
  const d = disk(), store = createStore(d);
  as('', (turn) => {
    const b = planBook(store, MINE, 2103); assert.deepEqual([b.away, b.kept], [true, false]); b.setMoves([cut('1')]); b.rename('Just looking'); assert.equal(b.kept, false); assert.equal(d.raw.size, 0); assert.deepEqual(names(planBook(store, MINE, 2103)), ['Just looking'], 'it lasts while they work');
    turn(MINE); const own = planBook(store, MINE, 2103); assert.deepEqual(names(own), ['My plan']); own.rename('Kept'); turn(''); assert.deepEqual(names(planBook(store, MINE, 2103)), ['My plan']);
    turn(MINE); const back = planBook(store, MINE, 2103); assert.equal(back.plan.n, 'Kept'); assert.equal(back.undo(), true, 'the same person can still undo'); assert.equal(back.plan.n, 'My plan');
  });
});
test('whose: open pages are told when the person changes, once, and not when the same person is checked again', () => {
  as(MINE, (turn) => { let told = 0; planBook(createStore(disk()), MINE, 2104).watch(() => { told++; }); turn(MINE); assert.equal(told, 0); turn(OTHER); assert.equal(told, 1); });
});
test('whose: the trade being put together follows the same rule', () => {
  const store = createStore(disk()), at = (who, team) => as(who, () => { const p = placeFor(store, team); return p.away ? null : p.key(`plans.trade.${team}`); });
  assert.equal(at(MINE, MINE), 'plans.trade.0001'); assert.notEqual(at(OTHER, MINE), at(MINE, MINE)); assert.notEqual(at('0003', MINE), at(OTHER, MINE)); assert.equal(at('', MINE), null);
});

// ---------- two tabs: each has its own copy of the page's code, and one browser underneath ----------
let copies = 0; const listeners = []; globalThis.addEventListener ??= (name, fn) => { if (name === 'storage') listeners.push(fn); };
const tabs = async (season, d = disk()) => { const open = async () => (await import(`../src/data/plans.js?tab-${++copies}`)).planBook(createStore(d), MINE, season); const from = listeners.length, a = await open(), b = await open(), key = `ups2.f0.plans.${MINE}.${season}`;
  return { a, b, d, kept: () => JSON.parse(d.raw.get(key)), hear: (value = d.raw.get(key)) => listeners.slice(from).forEach((fn) => fn({ key, newValue: value ?? null, storageArea: d })) }; };

test('two tabs: a change to one plan and a change to another are both there, in both tabs', async () => {
  const start = await tabs(2110); start.a.rename('One'); start.a.add(null, 'Two'); const { a, b, kept, hear } = await tabs(2110, start.d);
  a.open(a.plans[0].id); a.setMoves([cut('1')]); b.open(b.plans[1].id); b.setMoves([cut('2')]); assert.deepEqual(kept().list.map((p) => [p.n, p.moves]), [['One', [cut('1')]], ['Two', [cut('2')]]]);
  assert.deepEqual(a.plans[1].moves, []); let told = 0; a.watch(() => { told++; }); hear(); assert.deepEqual(a.plans[1].moves, [cut('2')]); assert.equal(told, 1); assert.equal(a.plan.n, 'One', 'the plan open here stays open'); assert.deepEqual([a.news, b.news], [[], []]);
});
test('two tabs: the same plan changed in both is kept twice, and both tabs say so', async () => {
  const start = await tabs(2111); start.a.rename('Spring'); const { a, b, kept, hear } = await tabs(2111, start.d);
  a.setMoves([cut('1')]); b.setMoves([cut('2')]); assert.deepEqual(kept().list.map((p) => [p.n, p.moves]), [['Spring', [cut('2')]], ['Spring, second copy', [cut('1')]]]);
  assert.match(b.news.join(), /“Spring” was changed in two tabs\. Both are kept/); hear(); assert.match(a.news.join(), /changed in two tabs/); assert.equal(a.plans.length, 2); a.seenNews(); assert.deepEqual(a.news, []);
});
test('two tabs: undo takes back only what this tab did', async () => {
  const start = await tabs(2112); start.a.rename('One'); const { a, b, kept, hear } = await tabs(2112, start.d);
  a.setMoves([cut('1')]); hear(); b.add(null, 'From the other tab'); hear(); assert.equal(a.undo(), true); assert.deepEqual(kept().list.map((p) => [p.n, p.moves]), [['One', []], ['From the other tab', []]]);
  hear(); b.undo(); assert.deepEqual(kept().list.map((p) => p.n), ['One']); assert.equal(b.undo(), false);
});
test('two tabs: deleted here but changed there stays, and says so; deleted there and untouched here goes', async () => {
  const start = await tabs(2113); start.a.rename('One'); start.a.add(null, 'Two'); const { a, b, kept, hear } = await tabs(2113, start.d);
  a.open(a.plans[1].id); a.setMoves([cut('5')]); assert.equal(b.plan.n, 'Two'); b.remove(); assert.deepEqual(kept().list.map((p) => p.n).sort(), ['One', 'Two']); assert.match(b.news.join(), /“Two” was deleted here and changed in another tab, so it was kept\./);
  hear(); a.open(a.plans.find((p) => p.n === 'Two').id); a.remove(); hear(); assert.deepEqual(b.plans.map((p) => p.n), ['One']);
});
test('two tabs: scenarios and checks from both are kept, the newest first', async () => {
  const { a, b, kept, hear } = await tabs(2114); const one = a.keep('First', snap); hear(); b.keep('Second', { ...snap, at: 2 }); a.check(one, { found: [], at: 3 });
  assert.deepEqual(kept().saved.map((s) => s.n), ['Second', 'First']); assert.equal(kept().checks.length, 1); hear(); assert.equal(b.checksOf(one).length, 1);
});
test('two tabs: past eight plans between them nothing is dropped, and neither can add more', async () => {
  const start = await tabs(2115); while (start.a.plans.length < MOST_PLANS - 1) start.a.add(); const { a, b, d, kept, hear } = await tabs(2115, start.d);
  a.add(null, 'Eighth here'); b.add(null, 'Eighth there'); assert.equal(kept().list.length, MOST_PLANS + 1); hear(); assert.equal(a.add(), null); assert.equal(b.add(), null);
  const later = (await tabs(2115, d)).a; assert.equal(later.plans.length, MOST_PLANS + 1); assert.deepEqual(later.lost, []);
});
test('two tabs: everything cleared in one tab is gone in the other', async () => { const { a, b, d, hear } = await tabs(2116); a.rename('Gone soon'); hear(); assert.deepEqual(names(b), ['Gone soon']); d.raw.clear(); hear(null); assert.deepEqual([names(a), names(b), b.undo()], [['My plan'], ['My plan'], false]); });
test('two tabs: a browser that stops keeping things halfway loses nothing that is on screen', async () => {
  const d = disk(), store = createStore(d), b = planBook(store, MINE, 2117); b.rename('One'); b.add(null, 'Two'); d.setItem = () => { throw new Error('full'); }; b.setMoves([cut('1')]); b.setMoves([cut('2')]); assert.equal(b.kept, false); assert.deepEqual(names(b), ['One', 'Two']); assert.deepEqual(b.plan.moves, [cut('2')]);
});
test('two tabs: whatever order things happen in, a plan or scenario is gone only if someone deleted it', async () => {
  for (let seed = 1; seed <= 60; seed++) {
    const d = dice(seed), t = await tabs(2200 + seed), made = new Set(), dropped = new Set(); let n = 0;
    for (let i = 0; i < 25; i++) {
      const book = d.pick([t.a, t.b]), kind = d.pick(['add', 'moves', 'moves', 'rename', 'remove', 'keep', 'forget', 'hear', 'open']);
      if (kind === 'hear' && t.d.raw.size) { t.hear(); assert.deepEqual(t.a.plans.map((p) => p.id).sort(), t.b.plans.map((p) => p.id).sort(), `seed ${seed}`); }
      if (kind === 'add') { const p = book.add(null, 'P' + ++n); if (p) made.add(p.id); } if (kind === 'keep') { const id = book.keep('S' + ++n, snap); if (id) made.add(id); }
      if (kind === 'moves') book.setMoves([cut(String(++n))]); if (kind === 'rename') book.rename('N' + ++n); if (kind === 'open') book.open(d.pick(book.plans).id);
      if (kind === 'remove') { dropped.add(book.plan.id); book.remove(); } if (kind === 'forget' && book.saved[0]) { dropped.add(book.saved[0].id); book.forget(book.saved[0].id); }
    }
    t.a.setMoves([cut('1')]); t.b.setMoves([cut('2')]); const end = t.kept(), left = new Set([...end.list, ...end.saved].map((x) => x.id)); for (const id of made) assert.ok(left.has(id) || dropped.has(id), `seed ${seed}: ${id} vanished`);
    assert.equal(left.size, end.list.length + end.saved.length, 'nothing is there twice under one id');
  }
});
