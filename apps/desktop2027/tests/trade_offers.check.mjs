// The two reads this site's door doesn't offer yet (the owner's trade offers, and what the league says can be added now), the trade numbers, and the
// buttons built on them. A made-up league only: no request leaves this file, no sign-in is real, and nothing here can send.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openSession } from '../src/live/session.js';
import { createReads, READS, WAITING } from '../src/live/reads.js';
import relay from '../hosted-live/read_relay.js';
import { READ } from '../src/components/kit/kit.js';
import { capRoom } from '../src/data/cap_room.js';
import { acquireKind, addsLine, addProblem } from '../src/components/market/add.js';
import { tradeAddress, tradeHref, heldPicks, tradeArgs, salaryLimit, tradeProblem, tradeEffect, readOffer, counterDraft, isOnList } from '../src/components/market/trade_math.js';

const SERVER = 'https://league.example', FIRST = 'made+up/value==', SECOND = 'someone/else==';
const offer = (id, from, to, gives, gets, more = {}) => ({ trade_id: id, from_franchise_id: from, to_franchise_id: to, will_give_up: gives, will_receive: gets, created_at: '2026-12-20T15:00:00.000Z', from_franchise_name: 'Private Person', ...more });
function league(change = {}) {
  const L = { log: [], status: {}, window: 'bbid', write: true, offers: { incoming: [offer('9', '0002', '0001', '200,FP_0002_2027_2,BB_3000', '100,DP_0_3', { message: 'private words', comment: 'more private words', raw_comment: '[UPS_TWB_META:x] private words' })], outgoing: [offer('7', '0001', '0002', '101', '201,??')] }, ...change };
  const route = {
    '/api/me': (q) => ({ configured: true, franchise_id: q.get('MFL_USER_ID') === FIRST ? '0001' : '0002', franchise_name: 'Made Up' }),
    '/api/trades/proposals': (q) => (q.get('MFL_USER_ID') === FIRST ? { ok: true, ...L.offers } : { ok: true, incoming: [], outgoing: [] }),
    '/api/waivers/state': () => ({ ok: true, write_enabled: L.write, window: { mode: L.window, fcfs_closes_label: '1:00 PM ET' }, limits: { known: true } }),
    '/api/waivers/availability': () => ({ ok: true, players: { 900: { code: L.window === 'fcfs' ? 'available_now' : 'waivers', badge: 'Free', headline: 'Free' }, 901: { code: 'locked', badge: 'Locked', headline: 'Locked' } } }),
  };
  const mfl = { players: () => ({ players: { player: ['900', '901'].map((id) => ({ id, name: `Last${id}, First`, position: 'RB', team: 'AAA' })) } }), freeAgents: () => ({ freeAgents: { leagueUnit: { player: [{ id: '900' }, { id: '901' }] } } }) };
  L.connect = async (address, o = {}) => {
    const u = new URL(address), q = u.searchParams, what = q.get('TYPE') || u.pathname; L.log.push({ method: o.method || 'GET', what, fid: q.get('franchise_id') ?? q.get('F') ?? q.get('fid') });
    const status = L.status[what] ?? 200, body = status === 200 ? (q.get('TYPE') ? mfl[what](q) : route[what](q)) : { ok: false };
    return { ok: status === 200, status, headers: { get: () => null }, text: async () => JSON.stringify(body) };
  };
  return L;
}
function open(connect, signIn = FIRST) {
  const kept = new Map(), on = {}, clock = { t: 0 }, now = () => Date.now() + clock.t; let at = new URL(`https://site.example/${signIn ? `#MFL_USER_ID=${encodeURIComponent(signIn)}` : ''}`);
  const env = { location: { get href() { return at.href; } }, history: { replaceState: (a, b, to) => { at = new URL(to, at); } }, crypto: globalThis.crypto, localStorage: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) }, addEventListener: (k, f) => { on[k] = f; } };
  const session = openSession({ env, config: { workerBase: SERVER, leagueId: '74598', season: '2026' }, connect, now });
  return { session, clock, reads: createReads({ phone: session.phone, now }), go: (to) => { at = new URL(to, at); on.hashchange?.(); } };
}

test('offers: only what is traded, with whom and when. No name, note or message comes out, only that there is a note', async () => {
  const L = league(), { session, reads } = open(L.connect); await session.check(); const r = await reads.load('myOffers'); assert.equal(r.state, 'ready', r.why);
  assert.deepEqual(r.data.offers[0], { id: '9', incoming: true, team: '0002', give: ['100', 'DP_0_3'], get: ['200', 'FP_0002_2027_2', 'BB_3000'], unread: 0, at: Date.parse('2026-12-20T15:00:00Z'), hasNote: true });
  assert.deepEqual([r.data.offers[1].incoming, r.data.offers[1].unread, r.data.offers[1].hasNote, r.data.unread], [false, 1, false, 0], 'a part that can’t be read is counted');
  assert.doesNotMatch(JSON.stringify(r), /private|Person|UPS_TWB|\?\?|made/i); assert.ok(L.log.every((x) => x.method === 'GET'));
});
test('offers: signed-in only, never another team’s, and gone the moment the owner changes', async () => {
  const L = league(), nobody = open(L.connect, ''); assert.equal((await nobody.reads.load('myOffers')).state, 'signed_out'); assert.equal(L.log.length, 0);
  const { session, reads, go } = open(L.connect); await session.check(); await reads.load('myOffers', { fid: '0002' }); assert.equal(reads.snapshot('myOffers').data.offers.length, 2, 'an asked-for team is ignored');
  go(`#MFL_USER_ID=${encodeURIComponent(SECOND)}`); assert.equal(reads.snapshot('myOffers').data, null); await session.check(); assert.deepEqual((await reads.load('myOffers')).data, { offers: [], unread: 0 });
  session.signOut(); assert.equal(reads.snapshot('myOffers').state, 'signed_out'); assert.equal(reads.snapshot('myOffers').data, null);
  const strange = open(league({ offers: { incoming: [offer('5', '0003', '0004', '1', '2')], outgoing: [] } }).connect); await strange.session.check(); assert.deepEqual((await strange.reads.load('myOffers')).data, { offers: [], unread: 1 }, 'an offer between two other teams is never shown');
});
test('offers and adds: a fault is not an empty list, and a send makes both read again', async () => {
  const L = league({ status: { '/api/trades/proposals': 500, '/api/waivers/state': 500 } }), { session, reads } = open(L.connect); await session.check();
  for (const n of Object.keys(WAITING)) { const r = await reads.load(n); assert.ok(READ.includes(r.state)); assert.equal(r.state, 'failed'); assert.equal(r.data, null); }
  L.status = {}; for (const n of Object.keys(WAITING)) assert.equal((await reads.load(n)).state, 'ready'); reads.invalidate(); for (const n of Object.keys(WAITING)) assert.equal(reads.snapshot(n).state, 'stale');
  for (const n of Object.keys(WAITING)) assert.ok(!READS.includes(n), 'not listed with the reads this site offers');
});
test('through the real relay both answer "unavailable", and neither reaches the league', async () => {
  const before = globalThis.fetch, reached = []; globalThis.fetch = async (href) => { const u = new URL(href); reached.push(u.pathname); return new Response(JSON.stringify(u.pathname === '/api/me' ? { configured: true, franchise_id: '0001', franchise_name: 'Made Up' } : { ok: true }), { status: 200 }); };
  try {
    const { createConnect } = await import('../src/live/connect.js');
    const o = open(createConnect({ server: SERVER, ask: (at, init) => relay.fetch(new Request(`${SERVER}${at}`, { method: init.method, headers: init.headers })) })); await o.session.check();
    for (const n of Object.keys(WAITING)) { const r = await o.reads.load(n); assert.deepEqual([r.state, r.data], ['unavailable', null], n); }
    assert.ok(!reached.some((p) => /trades|waivers/.test(p)), reached.join());
  } finally { globalThis.fetch = before; }
});
test('adds: the league’s own answer decides, never the clock', async () => {
  const ask = async (change) => { const o = open(league(change).connect); return o.reads.load('addsNow'); };
  const shut = await ask(), now = await ask({ window: 'fcfs' }), off = await ask({ window: 'fcfs', write: false });
  assert.deepEqual(shut.data.players, { 900: 'bid' }); assert.deepEqual(now.data.players, { 900: 'add' }); assert.deepEqual(off.data.players, {});
  assert.deepEqual([acquireKind(null, '900'), acquireKind({ state: 'unavailable' }, '900'), acquireKind(now, '900'), acquireKind(now, '901'), acquireKind(shut, '900')], ['bid', 'bid', 'add', 'no', 'bid']);
  assert.match(addsLine({ state: 'unavailable' }), /can’t be checked here yet/); assert.match(addsLine(now), /open until 1:00 PM ET/); assert.match(addsLine(shut), /Blind bids are open/); assert.equal(addsLine(null), '');
  assert.match(addProblem({ drop: '', room: 5000, full: true }), /roster is full/); assert.match(addProblem({ drop: '', room: null, full: false }), /couldn’t be worked out/); assert.match(addProblem({ drop: '', room: 999, full: false }), /cap room/); assert.equal(addProblem({ drop: '', room: 1000, full: false }), '');
});

// ---------------- the trade numbers ----------------
// Team 0001: 20 + 10 active, a 6 on injured reserve (3 counts), a 4 on the taxi squad, 2 in adjustments: 35 of 40. Team 0002: 12 + 8 active: 20 of 40.
function snapshot() {
  const row = (playerId, franchiseId, rosterStatus, ...years) => ({ playerId, franchiseId, rosterStatus, currentSalary: years[0] * 1000, remainingYears: years.length, salarySchedule: years.map((n) => n * 1000), contractStatus: 'Vet-FAA', tcv: 0, aavSegments: [] });
  const rows = [row('1', '0001', 'ROSTER', 20, 22), row('2', '0001', 'ROSTER', 10), row('3', '0001', 'INJURED_RESERVE', 6, 6), row('4', '0001', 'TAXI_SQUAD', 4, 5), row('5', '0002', 'ROSTER', 12, 13), row('6', '0002', 'ROSTER', 8)];
  return { season: 2026, snapshotDate: '2026-10-01', contracts: { rows, unread: [], summaries: [{ franchiseId: '0001', capSetting: 40000, reportedSalary: 35000 }, { franchiseId: '0002', capSetting: 40000, reportedSalary: 20000 }] },
    rosters: { rows: rows.map(({ playerId, franchiseId, rosterStatus }) => ({ playerId, franchiseId, rosterStatus, name: `Player ${playerId}`, position: 'RB' })) }, adjustments: { teams: [{ franchiseId: '0001', total: 2000 }, { franchiseId: '0002', total: 0 }] },
    calendar: { rows: [{ season: 2026, key: 'freeAgentAuction', start: '2026-07-25' }, { season: 2026, key: 'finals', start: '2026-12-22' }] },
    draft: { inventory: [{ year: 2027, round: 6, originalFranchiseId: '0001', holderFranchiseId: '0001' }, { year: 2027, round: 2, originalFranchiseId: '0002', holderFranchiseId: '0001' }, { year: 2027, round: 1, originalFranchiseId: '0001', holderFranchiseId: '0002' }] } };
}
const side = (players = [], picks = [], salary = 0) => ({ players, picks, salary });
test('trade: both teams before and after, by season, through the one cap answer', () => {
  const s = snapshot(), e = tradeEffect(s, '0001', '0002', { mine: side(['1'], [], 4000), theirs: side(['5']) }), [now, next, last] = e.mine.years;
  assert.equal(capRoom({ snapshot: s, franchiseId: '0001' }).room, 5000);
  assert.deepEqual([now.sent, now.received, now.before, now.after, now.roomBefore, now.roomAfter], [20000, 12000, 33000, 25000, 5000, 9000], 'the 4,000 it sends stays on its own cap');
  assert.deepEqual([e.theirs.years[0].roomBefore, e.theirs.years[0].roomAfter], [20000, 16000], '12,000 out, 20,000 in, 4,000 of it paid for');
  assert.deepEqual([next.sent, next.received, next.roomBefore, next.roomAfter], [22000, 13000, 12000, 21000], 'injured reserve counts in full next season'); assert.equal(last.roomAfter, null);
  assert.deepEqual([e.mine.roster, e.mine.over, e.mine.why], [{ before: 2, after: 2 }, null, null]);
});
test('trade: a taxi or injured player arrives active at his full salary, and going over the cap is said', () => {
  const s = snapshot(), a = tradeEffect(s, '0001', '0002', { mine: side(['3', '4']), theirs: side(['6']) });
  assert.equal(a.mine.years[0].roomAfter, 0, '3,000 of injured reserve out, 8,000 in: exactly at the cap is allowed'); assert.equal(a.mine.over, null);
  assert.equal(a.theirs.years[0].roomAfter, 18000, 'both count in full'); assert.deepEqual(a.theirs.roster, { before: 2, after: 3 });
  assert.deepEqual(tradeEffect(s, '0001', '0002', { mine: side([], ['f2027-2-0002']), theirs: side(['6']) }).mine.over, { amount: 3000, applies: true });
});
test('trade: what isn’t known is said, never counted as nothing', () => {
  const blank = snapshot(); blank.contracts.rows = blank.contracts.rows.filter((r) => r.playerId !== '5'); blank.contracts.unread = [{ playerId: '5', franchiseId: '0002', rosterStatus: 'ROSTER' }];
  const e = tradeEffect(blank, '0001', '0002', { mine: side(['2']), theirs: side(['5']) }); assert.equal(e.mine.years[0].roomAfter, null); assert.equal(e.mine.years[0].received, null); assert.match(e.mine.why, /isn’t filled in/);
  const none = snapshot(); none.contracts.summaries = []; const n = tradeEffect(none, '0001', '0002', { mine: side(['2']), theirs: side(['5']) }); assert.equal(n.mine.years[0].roomAfter, null); assert.match(n.mine.why, /can’t be worked out/);
  assert.equal(salaryLimit(blank, ['5']), null); assert.equal(heldPicks({}, '0001'), null);
});
test('trade: picks held only, half the salary sent, and the action’s own tokens and units', () => {
  const s = snapshot(); assert.deepEqual(heldPicks(s, '0001'), ['f2027-2-0002'], 'no round 6, and by who holds it');
  assert.equal(salaryLimit(s, ['1', '4']), 10000, 'taxi squad salary doesn’t count'); assert.equal(salaryLimit(s, []), 0);
  const problem = (mine, theirs) => tradeProblem(s, { mine, theirs })?.text ?? null;
  assert.match(problem(side(), side(['5'])), /you send/); assert.match(problem(side(['1']), side()), /you get/); assert.match(problem(side(['1'], [], 11000), side(['5'])), /\$10,000/); assert.match(problem(side(['1'], [], 1500), side(['5'])), /whole thousands/); assert.match(problem(side([], ['f2027-2-0002'], 1000), side(['5'])), /needs a player/); assert.equal(problem(side(['1'], [], 10000), side(['5'])), null);
  assert.deepEqual(tradeArgs({ partner: '0002', mine: side(['1'], ['f2027-2-0002'], 4000), theirs: side(['5']), note: ' hi ', counterOf: '9' }), { to: '0002', give: ['P_1', 'FP_0002_2027_2'], get: ['P_5'], capGive: 4, capGet: 0, note: 'hi', counterOf: '9' });
  assert.deepEqual(tradeAddress(tradeHref('0002', '5')), { view: 'builder', playerId: '5' }); assert.equal(tradeAddress('#/market/trade-war-room/offers').view, 'offers'); assert.equal(tradeAddress('#/market/trade-war-room').playerId, null);
});
test('counter: starts as their offer, and names what can’t be put in', () => {
  const o = readOffer({ id: '9', incoming: true, team: '0002', give: ['1', 'DP_0_3'], get: ['P_5', 'FP_0001_2027_1', 'BB_3000'], unread: 0 }, 2026);
  assert.deepEqual(o.give, ['p1', 'd2026-1-04']); assert.deepEqual(counterDraft(o), { mine: side(['1']), theirs: side(['5'], ['f2027-1-0001'], 3000), left: 1 });
  const sent = { partner: '0002', mine: side(['1']), theirs: side(['5'], ['f2027-1-0001']) }; assert.ok(!isOnList([o], sent)); assert.ok(isOnList([{ ...o, incoming: false, give: ['p1'] }], sent));
});
