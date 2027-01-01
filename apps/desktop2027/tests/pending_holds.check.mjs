// What an unsettled move holds back, move by move, and how it ends. Made-up players and a made-up clock; nothing is sent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/core/store.js';
import { pendingSends, unsettledIn, contractMark, endWords } from '../src/live/pending.js';

const ME = '0001', HIM = '0002', MIN = 60 * 1000;
const NEXT = { cut: { action: 'roster_move', move: 'drop' }, ir: { action: 'roster_move', move: 'to_ir' }, taxi: { action: 'roster_move', move: 'from_taxi' }, contract: { action: 'extension' }, tag: { action: 'tag' }, offer: { action: 'trade_offer' }, accept: { action: 'trade_answer', answer: 'accept' }, claim: { action: 'add_player' }, bid: { action: 'waiver_bids' }, lineup: { action: 'lineup' }, block: { action: 'trade_block' }, reject: { action: 'trade_answer', answer: 'decline' } };
function open() { const kept = new Map(), clock = { t: 1e12 }, p = pendingSends({ store: createStore({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) }), now: () => clock.t }); return { p, clock, send: (m, touch, more = {}) => { const id = p.begin(ME, { key: 'k', title: 'Sent', ...m, playerId: touch.length === 1 ? touch[0] : null, touch, ...more }); p.end(ME, id, 'not_confirmed'); return id; } }; }
const league = (...players) => ({ season: 2026, teams: [{ id: ME, players: [{ id: '99' }] }, { id: HIM, players: [{ id: '98' }] }], byId: Object.fromEntries(players.map(([id, franchiseId, status = 'active']) => [id, { id, franchiseId, status }])) });

test('the whole table: what each unsettled move stops for the same player, and what it only warns about', () => {
  const all = Object.keys(NEXT), own = ['cut', 'ir', 'taxi', 'contract', 'tag', 'offer', 'accept', 'claim', 'bid'];
  const TABLE = { cut: [own, []], claim: [own, []], accept: [own, []], ir: [['cut', 'ir', 'taxi', 'offer', 'accept', 'claim', 'bid'], []], taxi: [['cut', 'ir', 'taxi', 'offer', 'accept', 'claim', 'bid'], []], contract: [['cut', 'contract', 'tag', 'offer', 'accept', 'claim'], ['ir', 'taxi', 'bid']], tag: [['cut', 'contract', 'tag', 'offer', 'accept', 'claim'], ['ir', 'taxi', 'bid']],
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
  const { p, clock, send } = open(), t = clock.t; send(NEXT.contract, ['7'], { was: contractMark({}), lines: ['2026: $5,000'] }); send(NEXT.accept, ['7', '20'], { deal: { kind: 'accept', give: ['7'], get: ['20'] } });
  for (let i = 1; i < 60; i += 1) p.settle(ME, league(['7', ME], ['20', HIM]), t + i * 60 * MIN); assert.deepEqual(p.list(ME).map((r) => r.state), ['pending', 'pending']);
});
test('an accepted trade is completed when MFL shows every player where the trade put him, not some of them', () => {
  const { p, clock, send } = open(); send(NEXT.accept, ['7', '20', '21'], { deal: { kind: 'accept', give: ['7'], get: ['20', '21'] } }); const state = () => p.list(ME)[0].state;
  p.settle(ME, league(['7', HIM], ['20', ME], ['21', HIM]), clock.t + MIN); assert.equal(state(), 'pending'); p.settle(ME, league(['7', ME], ['20', ME], ['21', ME]), clock.t + 2 * MIN); assert.equal(state(), 'pending'); p.settle(ME, league(['7', HIM], ['20', ME], ['21', ME]), clock.t + 3 * MIN); assert.equal(state(), 'completed');
});
test('bids and offers are settled by the owner’s own lists on MFL', () => {
  const pick = { add_pid: '7', bid_dollars: 3000, drop_pid: '8' }, { p, clock, send } = open(), t = clock.t, states = () => p.list(ME).map((r) => r.state);
  send(NEXT.bid, ['7', '8'], { group: 1, bids: [pick], by: t + 60 * MIN }); p.settleLists(ME, { bids: [{ round: 1, picks: [{ ...pick, bid_dollars: 2000 }] }], readAt: t + MIN }); assert.deepEqual(states(), ['pending']); p.settleLists(ME, { bids: [{ round: 1, picks: [{ ...pick, bid_dollars: '3000' }] }], readAt: t + 2 * MIN }); assert.deepEqual(states(), ['completed']);
  const deal = { kind: 'offer', to: HIM, give: ['7'], get: ['20', 'FP_0002_2027_1'] }, mine = { id: '5', incoming: false, team: HIM, give: ['P_7'], get: ['FP_0002_2027_1', '20'] };
  send(NEXT.offer, ['7', '20'], { deal }); p.settleLists(ME, { offers: [{ ...mine, give: ['P_9'] }], readAt: t + 3 * MIN }); assert.equal(states()[0], 'pending'); p.settleLists(ME, { offers: [mine], readAt: t + 4 * MIN }); assert.equal(states()[0], 'completed');
  send(NEXT.reject, [], { offerId: '60', deal: { kind: 'answer', give: [], get: [] } }); p.settleLists(ME, { offers: [{ ...mine, id: '60', incoming: true }], readAt: t + 5 * MIN }); assert.equal(states()[0], 'pending'); p.settleLists(ME, { offers: [], readAt: t + 6 * MIN }); assert.equal(states()[0], 'pending', 'one read without it'); p.settleLists(ME, { offers: [], readAt: t + 12 * MIN }); assert.equal(states()[0], 'completed');
});
test('a list kept by an earlier build still holds back what it should', () => {
  const kept = new Map(), store = createStore({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) }), p = pendingSends({ store }); p.begin(ME, { key: 'k', action: 'roster_move', move: 'drop', playerId: '7' });
  const [key] = [...kept.keys()], old = JSON.parse(kept.get(key)); const strip = (v) => (Array.isArray(v) ? v.map(strip) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => !['touch', 'sort'].includes(k)).map(([k, x]) => [k, strip(x)])) : v); kept.set(key, JSON.stringify(strip(old)));
  assert.ok(pendingSends({ store: createStore({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) }) }).inTheWay(ME, { ...NEXT.contract, touch: ['7'] }));
});

const at = (n) => 1e12 + n * MIN, last = (p) => p.list(ME)[0] ?? {};
test('an offer MFL no longer lists is “not known”, never “didn’t happen”: it may have been answered', () => {
  const deal = { kind: 'offer', to: HIM, give: ['7'], get: ['20', 'BB_5000'] }, gone = open(); gone.send(NEXT.offer, ['7', '20'], { deal });
  gone.p.settleLists(ME, { offers: [], readAt: at(11) }); assert.equal(last(gone.p).state, 'pending'); gone.p.settleLists(ME, { offers: [], readAt: at(17) }); assert.equal(last(gone.p).state, 'unknown'); assert.doesNotMatch(endWords(last(gone.p)), /can be sent again|didn’t happen/); assert.match(endWords(last(gone.p)), /answered or expired/);
  const taken = open(), log = { type: 'TRADE', timestamp: String(at(1) / 1000), franchise: ME, franchise2: HIM, franchise1_gave_up: '7,', franchise2_gave_up: '20,BB_5000,' }; taken.send(NEXT.offer, ['7', '20'], { deal }); taken.p.settle(ME, league(['7', HIM], ['20', ME]), at(1)); assert.equal(last(taken.p).state, 'pending', 'the players alone don’t show the cap'); taken.p.settleLists(ME, { trades: [log], readAt: at(2) }); assert.equal(last(taken.p).state, 'completed', 'accepted since');
  const other = open(); other.send(NEXT.offer, ['7', '20'], { deal }); other.p.settleLists(ME, { offers: [{ id: '1', incoming: false, team: HIM, give: ['7'], get: ['20', 'BB_4000'] }], readAt: at(1) }); assert.equal(last(other.p).state, 'pending', 'other money is another offer');
  other.p.settleLists(ME, { offers: [{ id: '1', incoming: false, team: HIM, give: ['7'], get: ['BB_5000', '20'] }], readAt: at(2) }); assert.equal(last(other.p).state, 'completed');
});
test('a cancel is completed only after the league’s log shows the offer wasn’t accepted first', () => {
  const deal = { kind: 'cancel', to: HIM, give: ['7'], get: ['FP_0002_2027_1'] }, answer = { action: 'trade_answer', answer: 'cancel' }, trade = { type: 'TRADE', timestamp: String(at(1) / 1000), franchise: HIM, franchise2: ME, franchise1_gave_up: 'FP_0002_2027_1,', franchise2_gave_up: '7,' };
  const off = open(); off.send(answer, [], { offerId: '5', deal }); off.p.settleLists(ME, { offers: [], readAt: at(1) }); off.p.settleLists(ME, { trades: [], readAt: at(2) }); assert.equal(last(off.p).state, 'pending'); off.p.settleLists(ME, { trades: [], readAt: at(7) }); assert.equal(last(off.p).state, 'pending', 'one read of the offers'); off.p.settleLists(ME, { offers: [], readAt: at(8) }); off.p.settleLists(ME, { trades: [], readAt: at(8) }); assert.equal(last(off.p).state, 'completed');
  const back = open(), there = { id: '5', incoming: false, team: HIM, give: ['7'], get: ['FP_0002_2027_1'] }; back.send(answer, [], { offerId: '5', deal }); for (const [offers, t] of [[[], 1], [[there], 3], [[there], 12]]) back.p.settleLists(ME, { offers, readAt: at(t) }); back.p.settleLists(ME, { trades: [], readAt: at(13) }); assert.equal(last(back.p).state, 'pending', 'MFL still lists it');
  const made = open(); made.send(answer, [], { offerId: '5', deal }); made.p.settleLists(ME, { offers: [], readAt: at(1) }); made.p.settleLists(ME, { trades: [trade], readAt: at(2) }); assert.equal(last(made.p).state, 'not_made'); assert.match(endWords(last(made.p)), /the trade was made/);
  const picks = open(); picks.send(NEXT.accept, ['FP_0001_2027_2', 'FP_0002_2027_1'], { deal: { kind: 'accept', to: HIM, give: ['FP_0001_2027_2'], get: ['FP_0002_2027_1'] } }); picks.p.settleLists(ME, { trades: [trade], readAt: at(1) }); assert.equal(last(picks.p).state, 'pending');
  picks.p.settleLists(ME, { trades: [{ ...trade, franchise2_gave_up: 'FP_0001_2027_2,' }], readAt: at(2) }); assert.equal(last(picks.p).state, 'completed', 'a trade of picks alone is settled by the log'); 
});
test('bids are judged only by lists read before their waiver run; after it, an empty list says nothing', () => {
  const pick = { add_pid: '7', bid_dollars: 3000, drop_pid: '' }, by = at(30), run = (...looks) => { const o = open(); o.send(NEXT.bid, ['7'], { group: 1, bids: looks.shift(), by }); for (const [bids, t] of looks) o.p.settleLists(ME, { bids, readAt: at(t) }); return last(o.p); };
  assert.equal(run([pick], [[], 11], [[], 17]).state, 'not_made'); const late = run([pick], [[], 11], [[], 31]); assert.equal(late.state, 'unknown'); assert.match(endWords(late), /waiver run/); assert.equal(run([], [[], 1]).state, 'pending'); assert.equal(run([], [[], 1], [[], 7]).state, 'completed'); assert.equal(run([], [[], 1], [[{ round: 1, picks: [pick] }], 7], [[], 8]).state, 'pending', 'they were back in between'); assert.equal(run([], [[], 31]).state, 'unknown', 'a cancel read after the run');
});
test('three-team trades settle by the owner’s own list of them', () => {
  const legs = [{ from: ME, to: HIM, tokens: ['7'] }, { from: HIM, to: '0003', tokens: ['20'] }, { from: '0003', to: ME, tokens: ['FP_0003_2027_1'] }], three = { id: 'a', startedBy: ME, others: ['0003', HIM], at: at(0), legs: legs.map(({ from, to, tokens }) => ({ from, to, refs: tokens.map((t) => (/^\d+$/.test(t) ? `p${t}` : 'f')) })) };
  const send = () => { const o = open(); o.send({ action: 'three_team_trade' }, ['7', '20'], { deal: { kind: 'three', teams: [HIM, '0003'], legs } }); return o; }, on = send(); on.p.settleLists(ME, { threes: [three], readAt: at(1) }); assert.equal(last(on.p).state, 'completed');
  const no = send(); no.p.settleLists(ME, { threes: [{ ...three, at: at(-60), over: true }], readAt: at(11) }); no.p.settleLists(ME, { threes: [], readAt: at(17) }); assert.equal(last(no.p).state, 'not_made');
  for (const same of [{ ...three, at: null }, { ...three, at: at(-60), over: false }]) { const o = send(); for (const t of [11, 17]) o.p.settleLists(ME, { threes: [same], readAt: at(t) }); assert.equal(last(o.p).state, 'unknown', 'one like it is listed'); assert.doesNotMatch(endWords(last(o.p)), /can be sent again/); }
  for (const [state, over, end] of [['off', true, 'completed'], ['done', true, 'not_made'], ['running', false, 'not_made'], ['waiting', false, 'pending']]) { const o = open(); o.send({ action: 'three_team_cancel' }, [], { deal: { kind: 'three_cancel', id: 'a' } }); o.p.settleLists(ME, { threes: [{ ...three, state, over }], readAt: at(1) }); assert.equal(last(o.p).state, end, state); }
});
test('a contract that became another one is “not known”; one that didn’t change waits', () => {
  const was = { salary: '1000', years: '1', type: 'Veteran', special: '' }, o = open(), him = (c) => { const l = league(['7', ME]); Object.assign(l.byId['7'], c); return l; }; o.send(NEXT.contract, ['7'], { was: contractMark(was), lines: ['2026: $5,000'] });
  o.p.settle(ME, him(was), at(11)); o.p.settle(ME, him(was), at(60)); assert.equal(last(o.p).state, 'pending'); o.p.settle(ME, him({ ...was, salary: '2000' }), at(70)); assert.equal(last(o.p).state, 'pending'); o.p.settle(ME, him({ ...was, salary: '2000' }), at(76)); assert.equal(last(o.p).state, 'unknown'); assert.equal(o.p.inTheWay(ME, { ...NEXT.contract, touch: ['7'] }), null);
});
test('the same amount of money in two trades is not the same thing', () => { const { p, send } = open(); send(NEXT.accept, ['11', 'BB_5000']); assert.equal(p.inTheWay(ME, { ...NEXT.accept, touch: ['30', 'BB_5000'] }), null); });
test('what isn’t settled outlives “Clear everything” and a full browser, and nothing is sent that can’t be recorded', () => {
  const kept = new Map(); let full = false; const store = createStore({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { if (full) throw new Error('full'); kept.set(k, v); }, removeItem: (k) => kept.delete(k) }), p = pendingSends({ store });
  const id = p.begin(ME, { key: 'k', ...NEXT.cut, playerId: '7' }); p.end(ME, id, 'not_confirmed'); assert.equal(unsettledIn(store, `sends.${ME}`).length, 1); assert.equal(unsettledIn(store, 'plans.0001'), null);
  full = true; store.set('other', 1); assert.ok(p.inTheWay(ME, { ...NEXT.cut, touch: ['7'] }), 'still held after the browser filled up'); assert.equal(p.begin(ME, { key: 'k2', ...NEXT.cut, playerId: '8' }), null); assert.equal(p.inTheWay(ME, { ...NEXT.cut, touch: ['8'] }), null); assert.ok(p.begin(ME, { key: 'l', ...NEXT.lineup }), 'a lineup still goes');
});
test('an offer isn’t completed because its player got there another way, and a contract isn’t “another one” because the season turned', () => {
  const o = open(); o.send(NEXT.offer, ['7', 'FP_0002_2027_1'], { deal: { kind: 'offer', to: HIM, give: ['7'], get: ['FP_0002_2027_1'] } }); for (const t of [1, 20, 60]) o.p.settle(ME, league(['7', HIM]), at(t)); assert.equal(last(o.p).state, 'pending');
  const deal = (left, year) => ({ salary: '5000', years: String(left), type: 'Vet-Ext1', special: 'CL 2| TCV 10K| AAV 5K| Y1-5K, Y2-5K', year }), was = { salary: '5000', years: '1', type: 'Veteran', special: '' }, ext = (c, season) => { const e = open(); e.send(NEXT.contract, ['7'], { was: contractMark(was), lines: ['2026: $5,000', '2027: $5,000'] }); const l = league(['7', ME]); Object.assign(l.byId['7'], c); l.season = season; for (const t of [11, 20, 60]) e.p.settle(ME, l, at(t)); return last(e.p).state; };
  assert.equal(ext(deal(2), 2026), 'completed'); assert.equal(ext(deal(1), 2027), 'completed', 'the rest of it'); assert.equal(ext({ ...was, years: '0' }, 2027), 'pending');
});
test('two reads that saw different things are never two of the same', () => { const o = open(), was = { salary: '1000', years: '1', type: 'Veteran', special: '' }, see = (c, t) => { const l = league(['7', ME]); Object.assign(l.byId['7'], c); o.p.settle(ME, l, at(t)); }; o.send(NEXT.contract, ['7'], { was: contractMark(was), lines: ['2026: $5,000'] }); see({ ...was, salary: '2000' }, 11); see(was, 20); see({ ...was, salary: '2000' }, 30); assert.equal(last(o.p).state, 'pending'); });
