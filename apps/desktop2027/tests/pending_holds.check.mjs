// What an unsettled move holds back, move by move, and how it ends. Made-up players and a made-up clock; nothing is sent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/core/store.js';
import { pendingSends } from '../src/live/pending.js';

const ME = '0001', HIM = '0002', MIN = 60 * 1000;
const NEXT = { cut: { action: 'roster_move', move: 'drop' }, ir: { action: 'roster_move', move: 'to_ir' }, taxi: { action: 'roster_move', move: 'from_taxi' }, contract: { action: 'extension' }, tag: { action: 'tag' }, offer: { action: 'trade_offer' }, accept: { action: 'trade_answer', answer: 'accept' }, claim: { action: 'add_player' }, bid: { action: 'waiver_bids' }, lineup: { action: 'lineup' }, block: { action: 'trade_block' }, reject: { action: 'trade_answer', answer: 'decline' } };
function open() { const kept = new Map(), clock = { t: 1e12 }, p = pendingSends({ store: createStore({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) }), now: () => clock.t }); return { p, clock, send: (m, touch, more = {}) => { const id = p.begin(ME, { key: 'k', title: 'Sent', ...m, playerId: touch.length === 1 ? touch[0] : null, touch, ...more }); p.end(ME, id, 'not_confirmed'); return id; } }; }
const league = (...players) => ({ season: 2026, teams: [{ id: ME, players: [{ id: '99' }] }, { id: HIM, players: [{ id: '98' }] }], byId: Object.fromEntries(players.map(([id, franchiseId, status = 'active']) => [id, { id, franchiseId, status }])) });

test('the whole table: what each unsettled move stops for the same player, and what it only warns about', () => {
  const all = Object.keys(NEXT), own = ['cut', 'ir', 'taxi', 'contract', 'tag', 'offer', 'accept', 'claim', 'bid'];
  const TABLE = { cut: [own, []], claim: [own, []], accept: [own, []], ir: [['cut', 'ir', 'taxi', 'accept', 'claim', 'bid'], ['offer']], taxi: [['cut', 'ir', 'taxi', 'accept', 'claim', 'bid'], ['offer']], contract: [['cut', 'contract', 'tag', 'accept', 'claim'], ['ir', 'taxi', 'offer', 'bid']], tag: [['cut', 'contract', 'tag', 'accept', 'claim'], ['ir', 'taxi', 'offer', 'bid']],
    bid: [[], ['cut', 'ir', 'taxi', 'contract', 'tag', 'offer', 'accept', 'claim']], offer: [[], ['cut', 'ir', 'taxi', 'contract', 'tag', 'accept', 'claim']], reject: [[], []], lineup: [[], []], block: [[], []] };
  for (const [sent, [stops, warns]] of Object.entries(TABLE)) {
    const { p, send } = open(); send(NEXT[sent], ['7']);
    assert.deepEqual(all.filter((n) => p.inTheWay(ME, { ...NEXT[n], touch: ['7'] })), stops, `${sent} stops`); assert.deepEqual(all.filter((n) => p.warns(ME, { ...NEXT[n], touch: ['7'] }).length), warns, `${sent} warns`);
    assert.deepEqual(all.filter((n) => p.inTheWay(ME, { ...NEXT[n], touch: ['8'] }) || p.inTheWay(HIM, { ...NEXT[n], touch: ['7'] })), [], `${sent}: nobody else, and no other team`);
  }
});
test('every player and pick in a trade is held, whichever way it is written, and so is the player an add would drop', () => {
  const { p, send } = open(); send(NEXT.accept, ['11', 'P_12', 'FP_0002_2027_1']); send(NEXT.claim, ['13', '14']);
  for (const t of ['11', '12', 'P_11', 'FP_0002_2027_1']) assert.ok(p.inTheWay(ME, { ...NEXT.accept, touch: ['50', t] }), t);
  assert.ok(p.inTheWay(ME, { ...NEXT.contract, touch: ['14'] })); assert.equal(p.inTheWay(ME, { ...NEXT.accept, touch: ['FP_0002_2027_2'] }), null); assert.equal(p.inTheWay(ME, { ...NEXT.accept, touch: [] }), null);
});
test('bids hold only their own group, and an answer to an offer holds every other answer to it', () => {
  const { p, send } = open(); send(NEXT.bid, ['7', '8'], { group: 2, bids: [] }); send(NEXT.reject, [], { offerId: '55' });
  assert.ok(p.inTheWay(ME, { ...NEXT.bid, touch: [], group: 2 })); assert.equal(p.inTheWay(ME, { ...NEXT.bid, touch: ['7'], group: 3 }), null);
  assert.ok(p.inTheWay(ME, { ...NEXT.accept, touch: ['30'], offerId: '55' })); assert.ok(p.inTheWay(ME, { ...NEXT.offer, touch: ['30'], offerId: '55' }), 'a counter answers it too'); assert.equal(p.inTheWay(ME, { ...NEXT.accept, touch: ['30'], offerId: '56' }), null);
});
test('a move of one player ends as “didn’t happen” only by two reads well after it and well apart; one read, an early one or the same one never does', () => {
  for (const [m, seen] of [[NEXT.cut, ['7', ME]], [NEXT.ir, ['7', ME]], [NEXT.claim, null]]) {
    const { p, clock, send } = open(), t = clock.t, id = send(m, ['7']), now = league(...(seen ? [seen] : [])), state = () => p.list(ME).find((r) => r.id === id)?.state;
    p.settle(ME, now, t + MIN); p.settle(ME, now, t + 2 * MIN); assert.equal(state(), 'pending', 'too soon'); p.settle(ME, now, t + 11 * MIN); p.settle(ME, now, t + 11 * MIN); p.settle(ME, now, t + 12 * MIN); assert.equal(state(), 'pending', 'too close together');
    p.settle(ME, now, t + 17 * MIN); assert.equal(state(), 'not_made'); assert.equal(p.inTheWay(ME, { ...m, touch: ['7'] }), null, 'it can be sent again'); p.dismiss(ME, id); assert.deepEqual(p.list(ME), []);
  }
});
test('a contract or an accepted trade that MFL doesn’t show is never called failed, however long it takes', () => {
  const { p, clock, send } = open(), t = clock.t; send(NEXT.contract, ['7'], { was: 'x', lines: ['2026: $5,000'] }); send(NEXT.accept, ['7', '20'], { deal: { kind: 'accept', give: ['7'], get: ['20'] } });
  for (let i = 1; i < 60; i += 1) p.settle(ME, league(['7', ME], ['20', HIM]), t + i * 60 * MIN); assert.deepEqual(p.list(ME).map((r) => r.state), ['pending', 'pending']);
});
test('an accepted trade is completed when MFL shows every player where the trade put him, not some of them', () => {
  const { p, clock, send } = open(); send(NEXT.accept, ['7', '20', '21'], { deal: { kind: 'accept', give: ['7'], get: ['20', '21'] } }); const state = () => p.list(ME)[0].state;
  p.settle(ME, league(['7', HIM], ['20', ME], ['21', HIM]), clock.t + MIN); assert.equal(state(), 'pending'); p.settle(ME, league(['7', ME], ['20', ME], ['21', ME]), clock.t + 2 * MIN); assert.equal(state(), 'pending'); p.settle(ME, league(['7', HIM], ['20', ME], ['21', ME]), clock.t + 3 * MIN); assert.equal(state(), 'completed');
});
test('bids and offers are settled by the owner’s own lists on MFL', () => {
  const pick = { add_pid: '7', bid_dollars: 3000, drop_pid: '8' }, { p, clock, send } = open(), t = clock.t, states = () => p.list(ME).map((r) => r.state);
  send(NEXT.bid, ['7', '8'], { group: 1, bids: [pick] }); p.settleLists(ME, { bids: [{ round: 1, picks: [{ ...pick, bid_dollars: 2000 }] }], readAt: t + MIN }); assert.deepEqual(states(), ['pending']); p.settleLists(ME, { bids: [{ round: 1, picks: [{ ...pick, bid_dollars: '3000' }] }], readAt: t + 2 * MIN }); assert.deepEqual(states(), ['completed']);
  const deal = { kind: 'offer', to: HIM, give: ['7'], get: ['20', 'FP_0002_2027_1'] }, mine = { id: '5', incoming: false, team: HIM, give: ['P_7'], get: ['FP_0002_2027_1', '20'] };
  send(NEXT.offer, ['7', '20'], { deal }); p.settleLists(ME, { offers: [{ ...mine, give: ['P_9'] }], readAt: t + 3 * MIN }); assert.equal(states()[0], 'pending'); p.settleLists(ME, { offers: [mine], readAt: t + 4 * MIN }); assert.equal(states()[0], 'completed');
  send(NEXT.reject, [], { offerId: '60', deal: { kind: 'answer', give: [], get: [] } }); p.settleLists(ME, { offers: [{ ...mine, id: '60', incoming: true }], readAt: t + 5 * MIN }); assert.equal(states()[0], 'pending'); p.settleLists(ME, { offers: [], readAt: t + 6 * MIN }); assert.equal(states()[0], 'completed');
});
test('a list kept by an earlier build still holds back what it should', () => {
  const kept = new Map(), store = createStore({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) }), p = pendingSends({ store }); p.begin(ME, { key: 'k', action: 'roster_move', move: 'drop', playerId: '7' });
  const [key] = [...kept.keys()], old = JSON.parse(kept.get(key)); const strip = (v) => (Array.isArray(v) ? v.map(strip) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => !['touch', 'sort'].includes(k)).map(([k, x]) => [k, strip(x)])) : v); kept.set(key, JSON.stringify(strip(old)));
  assert.ok(pendingSends({ store: createStore({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) }) }).inTheWay(ME, { ...NEXT.contract, touch: ['7'] }));
});
