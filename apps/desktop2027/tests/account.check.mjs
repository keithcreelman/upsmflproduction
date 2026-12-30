// An owner's plans on their own account as well as in the browser: two made-up devices and a made-up league server that answers by the real one's rules
// (tests/lib/fake_account.mjs). What is asked for: nothing is replaced silently, nothing is shown as saved that isn't, nothing made here is ever lost.
import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/core/store.js';
import { setWhose, keepApart, personal, ownPlace } from '../src/core/whose.js';
import { createAccount, markOf } from '../src/data/account.js';
import { createSavedItems } from '../src/live/saved_items.js';
import { planBook } from '../src/data/plans.js';
import { alertChoices } from '../src/data/alert_choices.js';
import { fakeAccount } from './lib/fake_account.mjs';

const ME = '0001', YOU = '0002', cut = (id) => ({ k: 'cut', id }), part = {}, SNAP = { moves: [], pk: {}, buys: [], cap: {}, team: { 1: { y: [1000] } }, other: {}, held: [], season: 2026, lim: {}, booked: 0, room: 1000, res: { room: [1, 2, 3, 4] } }, day = (n) => Date.UTC(2026, 11, n);
let person = ME; beforeEach(() => { person = ME; setWhose(() => person); keepApart(true); }); afterEach(() => { setWhose(null); keepApart(false); });
const newLeague = (o) => { const L = fakeAccount({ people: { mine: ME, yours: YOU }, ...o }); L.saves = () => L.log.filter((x) => x.method === 'POST'); L.names = (fid = ME) => [...L.rows].filter(([k]) => k.startsWith(fid)).map(([, r]) => r.name || r.kind).sort(); return L; };
function device(L, { alerts = false, disk = new Map(), at = day(20), token = () => (person === ME ? 'mine' : person === YOU ? 'yours' : '') } = {}) {
  const store = createStore({ getItem: (k) => disk.get(k) ?? null, setItem: (k, v) => { disk.set(k, String(v)); }, removeItem: (k) => { disk.delete(k); } }), base = store.keys; store.keys = () => (void base, [...disk.keys()].map((k) => k.replace('ups2.f0.', ''))); const waits = [], heard = [], D = { store, disk, heard, now: at };
  D.account = createAccount({ alerts, client: createSavedItems({ door: L.door(), token, team: () => person }), store, who: () => person, seasons: ['2026', '2027'], now: () => D.now, later: (fn) => { waits.push(fn); return 1; }, heard: (t) => heard.push(t) });
  /** Lets everything that was going to happen, happen. */
  D.settle = async () => { for (let i = 0, idle = 0; idle < 4 && i < 5000; i++) { if (waits.length) { waits.splice(0).forEach((fn) => fn()); idle = 0; } else idle++; await new Promise((r) => setImmediate(r)); } };
  D.signIn = async () => { const p = D.account.person(); await D.settle(); await p; await D.settle(); }; D.look = async () => { const p = D.account.look(); await D.settle(); await p; await D.settle(); };
  Object.defineProperty(D, 'book', { get: () => planBook(store, person, 2027) }); D.names = () => D.book.plans.map((p) => p.n).sort(); D.stars = (ids) => { const p = ownPlace(store); p.store.set(p.key('watchlist.' + person), ids); }; return D;
}
/** Two devices that agree: one plan “Spring”, one scenario with a check, a watch list. */
async function pair() {
  const L = newLeague(), a = device(L); a.book.rename('Spring'); a.book.setMoves([cut('1')]); const s = a.book.keep('As it was', { snap: SNAP, txt: ['x'], pk: [], at: 5 }); a.book.check(s, { found: [], gaps: [], at: 6 }); a.stars(['7']); await a.signIn(); a.account.turn(true); await a.settle();
  const b = device(L, { at: day(21) }); await b.signIn(); L.log.length = 0; a.heard.length = b.heard.length = 0; return { L, a, b, s };
}

test('first sign-in: what is here is offered, nothing is sent before a yes, and a yes copies it once without taking anything away', async () => {
  const L = newLeague(), a = device(L); a.book.rename('Spring'); a.book.add(null, 'Rebuild'); const s = a.book.keep('Then', { snap: SNAP, txt: [], pk: [], at: 1 }); a.book.check(s, { found: [], at: 2 }); a.stars(['7']); personal(a.store).set('prefs', { theme: 'dark' }); const before = JSON.stringify([...a.disk]);
  await a.signIn(); assert.equal(a.account.phase, 'asking'); assert.deepEqual(a.account.offer, { plan: 2, scenario: 1, check: 1, watchlist: 1, settings: 1 }); assert.equal(L.saves().length, 0); assert.equal(JSON.stringify([...a.disk]), before); assert.equal(a.account.status().state, 'browser');
  a.account.turn(true); await a.settle(); assert.deepEqual(L.names(), ['Rebuild', 'Spring', 'Then', 'check', 'settings', 'watchlist']); assert.deepEqual(a.names(), ['Rebuild', 'Spring']); assert.equal(a.account.status().state, 'saved');
  const sent = L.saves().length; await a.look(); await a.look(); assert.equal(L.saves().length, sent, 'looking again sends nothing again'); assert.equal(L.rows.size, 6);
});
test('first sign-in: no is remembered, nothing is sent, and it still says this browser', async () => {
  const L = newLeague(), a = device(L); a.book.rename('Spring'); await a.signIn(); await a.account.turn(false); a.book.rename('Summer'); await a.settle(); const again = device(L, { disk: a.disk }); await again.signIn(); assert.equal(again.account.phase, 'browser'); assert.equal(L.saves().length, 0); assert.equal(again.account.status().state, 'browser');
  again.account.turn(true); await again.settle(); assert.deepEqual(L.names(), ['Summer']);
});
test('first sign-in on a second device: nothing to offer, so the account’s things come in and that is said; the blank plan it started with is not kept', async () => {
  const { L, a, b } = await pair(); assert.deepEqual(b.names(), ['Spring']); assert.deepEqual(b.book.plan.moves, [cut('1')]); assert.deepEqual([b.book.saved.length, b.book.checks.length], [1, 1]); assert.deepEqual(b.book.saved[0].snap, SNAP); assert.deepEqual([...b.disk.keys()].filter((k) => /watch/.test(k)), ['ups2.f0.watchlist.0001.by.0001']); assert.equal(b.account.status().state, 'saved');
  assert.equal(L.saves().length, 0); await b.look(); await a.look(); assert.equal(L.saves().length, 0, 'neither sends anything back');
  const c = device(L); await c.signIn(); assert.match(c.heard.join(), /^Brought in from your account: “Spring”, “As it was”, watchlist\.$/);
});
test('a change here is saved once, after a pause, and only the thing that changed', async () => {
  const { L, a } = await pair(); a.book.setMoves([cut('1'), cut('2')]); a.book.setMoves([cut('3')]); assert.equal(a.account.status().state, 'saving'); await a.settle(); assert.deepEqual(L.saves().map((x) => [x.kind, x.body.name]), [['plan', 'Spring']]); assert.equal(a.account.status().state, 'saved');
  assert.equal(L.log.filter((x) => x.method === 'GET').length, 0, 'and nothing had to be read for it');
});
test('changed on another device only: the newer one comes in, it is said, and undo here doesn’t bring the old one back over it', async () => {
  const { a, b } = await pair(); b.book.rename('Spring'); b.book.setMoves([cut('9')]); await b.settle(); await a.look(); assert.deepEqual(a.book.plan.moves, [cut('9')]); assert.match(a.heard.join(), /Changed on another device, so now the same here: “Spring”/); while (a.book.undo()); assert.deepEqual(a.book.plans.find((p) => p.n === 'Spring')?.moves, [cut('9')]);
});
test('changed on both: neither is replaced, both are shown with name and time, and nothing says saved', async () => {
  const { L, a, b } = await pair(); b.book.rename('Spring B'); await b.settle(); a.now = day(22); a.book.setMoves([cut('4')]); await a.settle();
  assert.equal(a.account.choices.length, 1); const [c] = a.account.choices; assert.deepEqual([c.why, c.kind, c.mine, c.theirs.name], ['both', 'plan', { name: 'Spring', at: day(22), holds: 1 }, 'Spring B']); assert.ok(c.theirs.at > 0); assert.equal(a.account.status().state, 'choose'); assert.deepEqual(a.account.list.filter((i) => i.kind === 'plan').map((i) => i.name), ['Spring B'], 'the list says what the account has');
  assert.deepEqual(a.book.plan.moves, [cut('4')]); assert.deepEqual(L.names().includes('Spring B'), true); a.book.setMoves([cut('5')]); await a.settle(); assert.ok(L.names().includes('Spring B'), 'still not replaced by a later change'); await a.look(); assert.equal(a.account.choices.length, 1); assert.match(a.heard.at(-1), /choose/); return part;
});
test('changed on both: keep mine as a new copy leaves two, on the account and on both devices', async () => {
  const { L, a, b } = await pair(); b.book.rename('Spring B'); await b.settle(); a.book.setMoves([cut('4')]); await a.settle(); const [c] = a.account.choices; assert.equal(a.account.canCopy(c.key), true); a.account.choose(c.key, 'copy'); await a.settle();
  assert.deepEqual(a.names(), ['Spring B', 'Spring, this device']); assert.deepEqual(a.book.plans.find((p) => p.n === 'Spring, this device').moves, [cut('4')]); assert.deepEqual(L.names().filter((n) => /Spring/.test(n)), ['Spring B', 'Spring, this device']); assert.equal(a.account.status().state, 'saved'); await b.look(); assert.deepEqual(b.names(), a.names());
});
test('changed on both: open the newer one drops the one here, and only then', async () => {
  const { a, b } = await pair(); b.book.rename('Spring B'); await b.settle(); a.book.setMoves([cut('4')]); await a.settle(); a.account.choose(a.account.choices[0].key, 'theirs'); await a.settle(); assert.deepEqual(a.names(), ['Spring B']); assert.deepEqual(a.book.plans[0].moves, [cut('1')]); assert.equal(a.account.status().state, 'saved');
});
test('changed to the same thing on both is no conflict', async () => { const { a, b } = await pair(); a.book.setMoves([cut('4')]); b.book.setMoves([cut('4')]); await b.settle(); await a.settle(); assert.deepEqual(a.account.choices, []); assert.equal(a.account.status().state, 'saved'); });
test('eight plans already: no copy can be made, and choosing one changes nothing', async () => {
  const { a, b } = await pair(); while (a.book.add()); await a.settle(); b.book.rename('Spring B'); await b.settle(); a.book.open(a.book.plans[0].id); a.book.setMoves([cut('4')]); await a.settle(); const [c] = a.account.choices; assert.equal(a.account.canCopy(c.key), false); assert.equal(await a.account.choose(c.key, 'copy'), false); assert.equal(a.account.choices.length, 1); assert.deepEqual(a.book.plans[0].moves, [cut('4')]);
});
test('a watch list or settings changed on both: put together, keep mine, or take the other', async () => {
  for (const [choice, want] of [['together', ['7', '8', '9']], ['mine', ['7', '9']], ['theirs', ['7', '8']]]) {
    const { a, b } = await pair(); b.stars(['7', '8']); await b.settle(); a.stars(['7', '9']); await a.settle(); const [c] = a.account.choices; assert.equal(c.key, 'watchlist'); a.account.choose('watchlist', choice); await a.settle(); await b.look();
    for (const d of [a, b]) assert.deepEqual([...d.store.get('watchlist.0001.by.0001')].sort(), want, choice); assert.equal(a.account.status().state, 'saved');
  }
});
test('deleting here deletes it on the account; its checks go with a scenario; undo puts it back', async () => {
  const { L, a, s } = await pair(); a.book.forget(s); await a.settle(); assert.deepEqual(L.names(), ['Spring', 'watchlist']); a.book.undo(); await a.settle(); assert.deepEqual(L.names(), ['As it was', 'Spring', 'check', 'watchlist']); assert.equal(a.account.status().state, 'saved');
});
test('deleted on another device: it stays here until the owner says, either way', async () => {
  for (const [choice, plans, saved] of [['keep', ['Spring'], 1], ['drop', ['Spring'], 0]]) {
    const { L, a, b, s } = await pair(); b.book.forget(s); await b.settle(); await a.look(); assert.equal(a.book.saved.length, 1); assert.deepEqual(a.account.choices.map((c) => [c.why, c.name, c.theirs]), [['deleted', 'As it was', null]]);
    a.account.choose(a.account.choices[0].key, choice); await a.settle(); assert.deepEqual([a.names(), a.book.saved.length, a.book.checks.length], [plans, saved, saved]); assert.equal(L.names().includes('As it was'), choice === 'keep'); assert.equal(L.names().includes('check'), choice === 'keep'); assert.equal(a.account.status().state, 'saved');
  }
});
test('deleted here but changed on another device: the changed one is not deleted without asking', async () => {
  for (const choice of ['theirs', 'drop']) { const { L, a, b } = await pair(); a.book.add(null, 'Other'); await a.settle(); await b.look(); b.book.open(b.book.plans.find((p) => p.n === 'Spring').id); b.book.setMoves([cut('8')]); await b.settle(); a.book.open(a.book.plans.find((p) => p.n === 'Spring').id); a.book.remove(); await a.settle();
    assert.ok(L.names().includes('Spring')); assert.equal(a.account.choices[0].why, 'deletedHere'); a.account.choose(a.account.choices[0].key, choice); await a.settle(); assert.equal(a.names().includes('Spring'), choice === 'theirs'); assert.equal(L.names().includes('Spring'), choice === 'theirs'); if (choice === 'theirs') assert.deepEqual(a.book.plans.find((p) => p.n === 'Spring').moves, [cut('8')]); }
});
test('storage that was cleared or can’t be read is never taken for a deletion: the account’s copy comes back', async () => {
  for (const harm of [(d) => d.disk.delete('ups2.f0.plans.0001.2027'), (d) => d.disk.set('ups2.f0.plans.0001.2027', '{'), (d) => d.disk.clear()]) { const { L, a } = await pair(), had = L.names(); harm(a); const next = device(L, { disk: a.disk }); await next.signIn(); if (next.account.phase === 'asking') { next.account.turn(true); await next.settle(); } next.book.add(null, 'More'); await next.settle(); for (const n of had) assert.ok(L.names().includes(n), n); assert.ok(next.names().includes('Spring')); }
});
test('an answer that never came: it never says saved, says it couldn’t be confirmed, and trying again settles it without a second copy', async () => {
  const { L, a } = await pair(); L.lose = 1; a.book.add(null, 'Lost answer'); await a.settle(); assert.equal(a.account.status().state, 'unconfirmed'); assert.match(a.account.status().text, /couldn’t confirm/); assert.equal(a.names().length, 2); await a.look(); assert.equal(a.account.status().state, 'saved'); assert.deepEqual(L.names().filter((n) => n === 'Lost answer').length, 1); assert.deepEqual(a.account.choices, []);
});
test('an answer that says saved: null, or names another item, or isn’t readable, is not a save', async () => {
  const bad = [[503, { ok: false, status: 'unconfirmed', reason: 'not_confirmed', saved: null }], [200, { ok: true, saved: null }], [200, { ok: true, status: 'saved', saved: true }], [200, { ok: true, status: 'saved', saved: true, item: { kind: 'plan', for_season: '2027', id: 'another', version: 5 } }], [502, null], [500, {}], [200, null]];
  for (const answer of bad) { const { L, a } = await pair(); L.tamper = () => answer; a.book.setMoves([cut('6')]); await a.settle(); assert.equal(a.account.status().state, 'unconfirmed', JSON.stringify(answer)); L.tamper = null; await a.look(); assert.equal(a.account.status().state, 'saved'); }
});
test('the account out of reach, or switched off: everything still works here, nothing says saved to the account, and it catches up later', async () => {
  const { L, a } = await pair(); L.down = true; await a.look(); assert.equal(a.account.phase, 'unreachable'); a.book.setMoves([cut('2')]); a.book.add(null, 'Offline'); await a.settle(); assert.equal(a.account.status().state, 'unreachable'); assert.deepEqual(a.names(), ['Offline', 'Spring']); L.down = false; await a.look(); assert.equal(a.account.status().state, 'saved'); assert.ok(L.names().includes('Offline'));
  L.on = false; await a.look(); assert.equal(a.account.phase, 'off'); assert.deepEqual(a.account.status(), { state: 'browser', text: '' }); a.book.rename('Still works'); await a.settle(); assert.ok(a.names().includes('Still works'));
});
test('something the account won’t take stays here and says why, once, while the rest is saved', async () => {
  const { L, a } = await pair(); a.book.keep('Damaged', { snap: { moves: [] }, txt: [], pk: [], at: 9 }); a.book.add(null, 'Fine'); await a.settle(); assert.ok(L.names().includes('Fine')); assert.ok(!L.names().includes('Damaged')); assert.equal(a.account.status().state, 'refused'); assert.match(a.account.status().text, /bad_contents/); const n = L.saves().length; a.book.rename('Fine too'); await a.settle(); assert.equal(L.saves().length, n + 1, 'it isn’t tried again and again');
});
test('two owners on one browser: each has their own things, and neither’s reach the other’s account', async () => {
  const { L, a } = await pair(); personal(a.store).set('prefs', { theme: 'hc' }); await a.settle(); person = YOU; const b = device(L, { disk: a.disk }); await b.signIn(); assert.equal(b.account.phase, 'on', 'nothing here is theirs to offer'); b.book.rename('Yours'); b.stars(['55']); await b.settle(); assert.deepEqual(L.names(YOU), ['Yours', 'watchlist']);
  assert.ok(!L.names(ME).includes('Yours')); planBook(b.store, ME, 2027).rename('About them'); await b.settle(); assert.ok(![...L.rows.values()].some((r) => r.name === 'About them'), 'a plan made while looking at another team stays in this browser');
  person = ''; await b.signIn(); assert.equal(b.account.phase, 'signed_out'); assert.equal(ownPlace(b.store, ME).away, true); assert.ok(L.log.filter((x) => x.fid === YOU).every((x) => x.fid !== ME));
});
test('someone signs out or changes while an answer is on its way: it lands nowhere', async () => {
  const { L, a } = await pair(); a.book.rename('Late'); const p = a.account.look(); person = YOU; a.account.person(); await a.settle(); await p; assert.deepEqual(L.names(YOU), []); assert.equal(a.store.get('account.0002', null)?.items?.['plan'] ?? null, null); assert.equal(planBook(a.store, YOU, 2027).plans.length, 1);
});
test('delete one, from the list: gone from the account and from here; when that can’t be confirmed nothing here changes', async () => {
  const { L, a } = await pair(); await a.look(); const one = a.account.list.find((i) => i.name === 'As it was'); L.lose = 1; let p = a.account.remove(`scenario:2027:${one.id}`); await a.settle(); assert.equal((await p).state, 'unconfirmed'); assert.equal(a.book.saved.length, 1);
  p = a.account.remove(`scenario:2027:${one.id}`); await a.settle(); assert.equal((await p).state, 'removed'); assert.equal(a.book.saved.length, 0); assert.deepEqual(L.names(), ['Spring', 'watchlist']); await a.look(); assert.deepEqual([a.account.choices, a.account.status().state], [[], 'saved']);
});
test('delete everything: the account is empty, this browser keeps its copy, and it isn’t put straight back', async () => {
  const { L, a } = await pair(); const p = a.account.removeEverything(); await a.settle(); assert.deepEqual((({ state, count }) => [state, count])(await p), ['removed', 4]); assert.equal(L.rows.size, 0); assert.deepEqual(a.names(), ['Spring']); a.book.rename('After'); await a.settle(); await a.look(); assert.equal(L.rows.size, 0); assert.equal(a.account.phase, 'browser');
});
test('to a file: everything with its contents, from the account, or from this browser when the account can’t be read, and it says which', async () => {
  const { L, a } = await pair(); let p = a.account.file(); await a.settle(); let f = JSON.parse((await p).text); assert.deepEqual([f.from, f.items.length], ['account', 4]); assert.deepEqual(f.items.find((i) => i.name === 'Spring').data.moves, [cut('1')]); L.down = true; p = a.account.file(); await a.settle(); f = JSON.parse((await p).text); assert.deepEqual([f.from, f.items.length], ['browser', 4]); assert.deepEqual(f.items.find((i) => i.name === 'As it was').data.snap, SNAP); assert.doesNotMatch(JSON.stringify(f), /mine"/);
});
test('a scenario from the account is the same record it was, to the last field, and is still only a saved version', async () => { const { a, b } = await pair(), { id, ...x } = a.book.saved[0], { id: other, ...y } = b.book.saved[0]; assert.equal(id, other); assert.deepEqual(y, x); assert.equal(b.book.plans.length, 1, 'it made no plan'); });
test('the mark of some contents doesn’t depend on the order of its fields, and does on everything else', () => { assert.equal(markOf('a', { x: 1, y: [1, { b: 2, c: 3 }] }), markOf('a', { y: [1, { c: 3, b: 2 }], x: 1 })); for (const [n, d] of [['b', { x: 1 }], ['a', { x: 2 }], ['a', { x: '1' }], ['a', { x: 1, z: null }]]) assert.notEqual(markOf('a', { x: 1 }), markOf(n, d)); });
test('an answer about another team, or that doesn’t say whose it is, is not used', async () => {
  for (const [path, change] of [['x', (b) => ({ ...b, franchise_id: YOU })], ['x', ({ franchise_id, ...b }) => (void franchise_id, b)]]) {
    void path; const { L, a } = await pair(), door = L.door(), client = createSavedItems({ door: { ...door, read: async (f, t) => { const r = await door.read(f, t); return new Response(JSON.stringify(change(await r.json())), { status: r.status }); } }, token: () => 'mine', team: () => ME }); void a;
    for (const r of [await client.list(), await client.all(), await client.open({ kind: 'watchlist' })]) assert.equal(r.state, 'unavailable');
  }
});
test('someone else signs in while several things are being saved: the rest stop there, and none of them go to the other person', async () => {
  const L = newLeague(), a = device(L); for (const n of ['A', 'B', 'C', 'D']) a.book.add(null, n); await a.signIn(); const real = L.answer; L.answer = (...x) => { const r = real(...x); if (x[0] === 'POST') { L.answer = real; person = YOU; } return r; };
  a.account.turn(true); await a.settle(); assert.equal(L.saves().length, 1); assert.deepEqual(L.names(YOU), []);
});
test('while something waits for a choice it isn’t sent again', async () => { const { L, a, b } = await pair(); b.book.rename('Spring B'); await b.settle(); a.book.setMoves([cut('4')]); await a.settle(); const n = L.saves().length; a.book.setMoves([cut('5')]); a.stars(['1']); await a.settle(); assert.deepEqual(L.saves().slice(n).map((x) => x.kind), ['watchlist']); });
test('a plan nobody has touched isn’t offered or saved, though a saved version beside it is', async () => { const L = newLeague(), a = device(L); a.book.keep('Then', { snap: SNAP, txt: [], pk: [], at: 1 }); await a.signIn(); assert.deepEqual(a.account.offer, { scenario: 1 }); a.account.turn(true); await a.settle(); assert.deepEqual(L.names(), ['Then']); });
test('deleted here while the account was out of reach, and changed on another device meanwhile: asked, not deleted', async () => {
  const { L, a, b } = await pair(); a.book.add(null, 'Other'); await a.settle(); L.down = true; await a.look(); a.book.open(a.book.plans.find((p) => p.n === 'Spring').id); a.book.remove(); await a.settle(); L.down = false; await b.look(); b.book.open(b.book.plans.find((p) => p.n === 'Spring').id); b.book.setMoves([cut('8')]); await b.settle();
  await a.look(); assert.ok(L.names().includes('Spring')); assert.deepEqual(a.account.choices.map((c) => [c.why, c.name]), [['deletedHere', 'Spring']]);
});
test('the very same plan copied from two browsers is kept once; a different plan with the same name is kept', async () => {
  const L = newLeague(), a = device(L), b = device(L); for (const d of [a, b]) { d.book.rename('Same'); d.book.setMoves([cut('1')]); } b.book.add(null, 'Mine too'); b.book.setMoves([cut('2')]); await a.signIn(); a.account.turn(true); await a.settle(); a.book.add(null, 'Mine too'); await a.settle();
  await b.signIn(); b.account.turn(true); await b.settle(); assert.deepEqual(L.names(), ['Mine too', 'Mine too', 'Same']); assert.deepEqual(b.names(), ['Mine too', 'Mine too', 'Same']); assert.equal(b.account.status().state, 'saved');
});
test('every kind of edit to a plan reaches the account: name, moves, auction spending, cap guess, undo and redo', async () => {
  const { L, a } = await pair(), row = () => [...L.rows.values()].find((r) => r.kind === 'plan' && r.id === a.book.plan.id), on = () => ({ name: row().name, ...JSON.parse(row().data) }), here = () => { const { id, n, go, ...x } = a.book.plan; void id; if (go.length) x.go = go; return JSON.parse(JSON.stringify({ name: n, ...x })); };
  // written into the plan in place, just as the plan page does it
  const edits = Object.entries({ name: () => a.book.rename('Renamed'), moves: () => a.book.setMoves([cut('3')]), undo: () => a.book.undo(), redo: () => a.book.redo(), buy: () => a.book.edit((_, p) => { p.buys.push({ id: 'b1', pos: '', amt: 1000, years: 1 }); }), amount: () => a.book.edit((_, p) => { p.buys[0] = { ...p.buys[0], amt: 7000 }; }), letGo: () => a.book.letGo('9', true), keepAgain: () => a.book.letGo('9', false), cap: () => a.book.edit((_, p) => { p.cap[2028] = 310000; }), less: () => a.book.edit((_, p) => { p.buys.splice(0, 1); }) });
  for (const [what, edit] of edits) { const before = JSON.stringify(here()); edit(); assert.notEqual(JSON.stringify(here()), before, what); await a.settle(); assert.deepEqual(on(), here(), what); }
});
test('turning it off while something waits for a choice puts the choice away, and turning it on asks again', async () => {
  const { a, b } = await pair(); b.book.rename('Spring B'); await b.settle(); a.book.setMoves([cut('4')]); await a.settle(); assert.equal(a.account.choices.length, 1); a.account.turn(false); await a.settle(); assert.equal(a.account.choices.length, 0); assert.deepEqual(a.book.plan.moves, [cut('4')]); a.account.turn(true); await a.settle(); assert.equal(a.account.choices.length, 1);
});
test('alert choices: their own switch; only the server’s two are sent, they reach the owner’s other device, and the other four stay in this browser', async () => {
  const L = newLeague(), a = device(L, { alerts: true }), b = device(L, { alerts: true, at: day(21) }), off = device(L); await a.signIn(); await b.signIn(); await off.signIn(); alertChoices(off.store).set('news', false); await off.settle(); assert.deepEqual(L.names(), [], 'with the switch off nothing goes');
  alertChoices(a.store).set('news', false); alertChoices(a.store).set('editorial', false); await a.settle(); assert.deepEqual(L.names(), ['alerts']); assert.deepEqual([...L.rows.values()].map((r) => JSON.parse(r.data)), [{ injury: false }]);
  alertChoices(b.store).set('editorial', true); await b.look(); assert.deepEqual(alertChoices(b.store).get(), { editorial: true, news: false }); assert.equal(b.account.status().state, 'saved');
  person = YOU; assert.deepEqual(alertChoices(a.store).get(), {}, 'another owner on the same browser sees none of it');
});
