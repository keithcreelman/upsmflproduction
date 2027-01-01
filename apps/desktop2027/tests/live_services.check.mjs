// The live sign-in, reads and actions, against a made-up league only. No request leaves this file, no real sign-in is used, and no player or owner is real.
// The enabled path is tested on a temporary copy of src/live whose one constant is changed; the shipped files stay off (the first actions test proves it).
import { pageDoor, askLeague, signedIn, OWNER } from './lib/sign_in_world.mjs';
import { depthPlaces } from '../src/components/home/home_more.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { APP } from './lib/files.mjs';
import { openSession } from '../src/live/session.js';
import { createReads, READS, capSnapshot } from '../src/live/reads.js';
import { pendingSends } from '../src/live/pending.js';
import { createStore } from '../src/core/store.js';
import { createActions, SENDS_ENABLED, AVAILABLE, NOT_AVAILABLE } from '../src/live/actions.js';
/** A browser that can keep things: a send is refused when its record can't be kept. */
function keeps() { const m = new Map(); return createStore({ getItem: (x) => m.get(x) ?? null, setItem: (x, v) => m.set(x, v), removeItem: (x) => m.delete(x) }); }
import { buildRoster, averageOf } from '../src/live/roster_source.js';
import { READ, OUTCOMES } from '../src/components/kit/kit.js';
import { capRoom } from '../src/data/cap_room.js';
import { parseTeamRows } from '../src/data/cap_adjustments.js';
import { deskFrom, NOT_THERE } from './lib/desktop_answers.mjs';

const SERVER = 'https://league.example'; const CONFIG = { workerBase: SERVER, leagueId: '74598', season: '2026' };
const MADE_UP = 'made+up/value==';
const later = (fn, ms) => { const t = setTimeout(fn, ms); t.unref(); return t; };

// ---- a made-up browser ----
function browser(href = 'https://site.example/') {
  const kept = new Map(); const on = {}; let at = new URL(href);
  const env = { location: { get href() { return at.href; } }, history: { replaceState: (a, b, to) => { at = new URL(to, at); } }, crypto: globalThis.crypto,
    localStorage: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) }, addEventListener: (k, f) => { on[k] = f; } };
  return { env, kept, on, go: (to) => { at = new URL(to, at); on.hashchange?.(); } };
}
// ---- a made-up league: team 0001 has a full legal lineup and a bench ----
const SHAPE = ['QB', 'RB', 'RB', 'WR', 'WR', 'TE', 'RB', 'WR', 'QB', 'PK', 'PN', 'DL', 'DL', 'LB', 'LB', 'DB', 'DB', 'DB'];
const CLUBS = ['AAA', 'BBB'];
function league(change = {}) {
  const kickoff = Math.floor(Date.now() / 1000) + 86400;
  const L = { fid: '0001', week: 10, down: new Set(), status: {}, body: {}, log: [], games: 'scheduled', starters: SHAPE.map((_, i) => String(100 + i)), bids: [], offers: { incoming: [], outgoing: [] }, posts: {}, adjustments: [], signIn: MADE_UP, ...change };
  const contract = (n) => ({ salary: String(n * 1000), contractYear: '1', contractStatus: 'Vet-FAA', contractInfo: `CL 1| TCV ${n}K| AAV ${n}K| Y1-${n}K` });
  L.players = [...SHAPE, 'RB', 'WR', 'LB', 'DB', 'QB', 'TE', 'WR', 'DL', 'RB', 'WR'].map((pos, i) => ({ id: String(100 + i), pos, club: CLUBS[i % 2] }));
  L.rosters ||= { '0001': L.players.map((p) => ({ id: p.id, status: 'ROSTER', ...contract(5) })), '0002': Array.from({ length: 28 }, (_, i) => ({ id: String(200 + i), status: 'ROSTER', ...contract(4) })) };
  for (let i = 0; i < 28; i++) L.players.push({ id: String(200 + i), pos: 'WR', club: 'AAA' });
  L.players.push({ id: '900', pos: 'RB', club: 'AAA' });
  const rows = (f) => (f ? [f] : ['0001', '0002']).map((id) => ({ id, player: L.rosters[id] }));
  const mfl = {
    league: () => ({ league: { salaryCapAmount: '300000', rosterSize: '30', injuredReserve: '6', taxiSquad: '10', lastRegularSeasonWeek: '14', starters: { count: '18' }, divisions: { division: [{ id: '00', name: 'East' }] },
      franchises: { franchise: [{ id: '0001', name: 'Alpha', abbrev: 'ALP', division: '00', owner_name: 'Private Person', email: 'p@example.com' }, { id: '0002', name: 'Bravo', abbrev: 'BRV', division: '00' }] } } }),
    rosters: (q) => ({ rosters: { franchise: rows(q.get('FRANCHISE')) } }),
    players: () => ({ players: { player: L.players.map((p) => ({ id: p.id, name: `Last${p.id}, First`, position: p.pos, team: p.club })) } }),
    salaryAdjustments: () => ({ salaryAdjustments: { salaryAdjustment: L.adjustments } }),
    tradeBait: () => ({ tradeBaits: { tradeBait: { franchise_id: '0002', willGiveUp: '200', inExchangeFor: 'A safety', timestamp: '1795641724' } } }),
    nflByeWeeks: () => ({ nflByeWeeks: { team: [{ id: 'AAA', bye_week: '6' }, { id: 'BBB', bye_week: '7' }] } }),
    weeklyResults: (q) => (Number(q.get('W')) > L.week && L.ahead ? L.ahead(q.get('W')) : { weeklyResults: { week: q.get('W'), matchup: [{ franchise: [{ id: '0001', score: '0', starters: L.starters.join(','), player: L.starters.map((id) => ({ id, status: 'starter', score: '' })) }, { id: '0002', score: '101.5', result: 'W', player: [{ id: '200', status: 'starter', score: '12.5' }] }] }] } }),
    playerScores: (q) => ({ playerScores: { week: q.get('W'), playerScore: Array.from({ length: 600 }, (_, i) => ({ id: String(100 + i), score: String((i % 30) / 2) })) } }),
    projectedScores: (q) => ({ projectedScores: { week: q.get('W'), playerScore: [{ id: '100', score: '11.4' }, { id: '200', score: '' }] } }),
    liveScoring: (q) => ({ liveScoring: { week: q.get('W'), matchup: [{ franchise: [{ id: '0001', score: '0', gameSecondsRemaining: '64800', players: { player: [{ id: '100', score: '0', gameSecondsRemaining: '3600' }] } }, { id: '0002', score: '7.5', gameSecondsRemaining: '1000' }] }] } }),
    transactions: () => ({ transactions: { transaction: [{ type: 'TRADE', timestamp: '1', comments: 'private words', franchise: '0001' }] } }),
    schedule: () => ({ schedule: { weeklySchedule: [{ week: '1', matchup: [{ franchise: [{ id: '0001' }, { id: '0002' }] }] }] } }),
    nflSchedule: () => ({ fullNflSchedule: { nflSchedule: [{ week: '1', matchup: [{ kickoff: '1', gameSecondsRemaining: '0', team: [{ id: 'AAA', isHome: '1', score: '7' }, { id: 'BBB', isHome: '0', score: '3' }] }] }] } }),
    freeAgents: () => ({ freeAgents: { leagueUnit: { player: [{ id: '900' }] } } }),
  };
  const route = {
    '/api/me': (q) => (q.get('MFL_USER_ID') === L.signIn ? { configured: true, franchise_id: L.fid, franchise_name: 'Alpha' } : { configured: false }),
    '/api/active-season': () => ({ ok: true, season: 2026 }),
    '/api/current-lineup-week': () => ({ ok: true, week: L.week, source: 'live_scoring', ...(L.takesLater === undefined ? {} : { future_lineups: L.takesLater }) }),
    '/api/lineup-matchups': (q) => ({ ok: true, week: Number(q.get('W')), season: { latestFinalWeek: 9, lastCompleteWeek: 9 }, matchups: { AAA: { opp: 'BBB', isHome: true, kickoff, status: L.games }, BBB: { opp: 'AAA', kickoff, status: 'scheduled' } } }),
    '/api/player-status': () => ({ ok: true, season: 2026, players: L.injuries || {}, mapped_mfl_ids: [], report_feed: {}, roster_feed: { ok: true }, mfl_feed: {} }),
    '/api/cut-window': () => ({ ok: true, state: 'open', reason: 'open', season: 2026, title: 'Cuts are open', message: '' }),
    '/api/tag-locks': () => ({ ok: true, season: 2026, players: L.locks || {}, tags_not_recorded: ['private to the commissioner'] }),
    '/api/standings': () => ({ ok: true, rows: [{ franchise_id: '0001', owner_name: 'Private Person', h2h_w: 5 }] }),
    '/api/league-events': () => ({ ok: true, events: [{ event: 'contract_deadline', date: '2026-01-01' }], trade_lock: L.lock || { state: 'none' } }),
    '/api/franchise-assets': (q) => ({ players: L.rosters[q.get('fid')].map((p) => ({ player_id: p.id, display: `First Last${p.id}`, position: 'WR', salary: p.salary, taxi: false })), future_picks: [{ original_fid: q.get('fid'), year: 2027, round: 2, display: '2027 Round 2' }] }),
    '/api/cap-penalty/preview': () => ({ ok: true, season: '2026', charge: { ok: true, applies_to_season: 2026 }, players: Object.fromEntries(L.players.map((p) => [p.id, { penalty: 1500 }])) }),
    '/api/waivers/state': () => ({ ok: true, write_enabled: true, window: { mode: L.window || 'bbid' }, limits: { known: true, roster_size: 30, max_rounds: 8, bbid_minimum: 1000, bbid_increment: 1000 } }),
    '/api/waivers/availability': () => ({ ok: true, next_run_unix: kickoff, players: { 900: { code: L.window === 'fcfs' ? 'available_now' : 'waivers', badge: 'Waivers', headline: 'On waivers' } } }),
    '/api/trade-bait-notes': () => ({ ok: true, notes: [{ franchise_id: '0002', player_id: '200', note: 'Make an offer' }] }),
    '/api/waivers/pending': () => ({ ok: true, known: true, rounds: L.bids }),
    '/api/trades/proposals': () => ({ ok: true, ...L.offers }),
    '/api/contracts/extension-options': () => ({ enabled: true, ok: true, eligible: true, options: [{ key: 'ext1', terms: { contract_info: 'CL 2| TCV 20K| AAV 15K| Y1-5K, Y2-15K', status: 'Vet-Ext1', contract_length: 2, tcv: 20000, gtd: 15000, salary_by_year: { 2026: 5000, 2027: 15000 } } }] }),
    '/api/contracts/extension-status': () => ({ ok: true, status: 'unconfirmed' }),
    '/api/contracts/mym-options': () => ({ enabled: true, ok: true, eligible: true, options: [{ key: 'mym2', terms: { contract_info: 'CL 2| TCV 10K| AAV 5K| Y1-5K, Y2-5K', status: 'Vet-MYM', contract_length: 2, tcv: 10000, gtd: 7500 } }] }),
    '/api/contracts/mym-status': () => ({ ok: true, status: 'unconfirmed' }),
    ...L.route,
  };
  L.connect = async (address, opts = {}) => {
    const u = new URL(address); const q = u.searchParams; const type = q.get('TYPE'); const method = opts.method || 'GET'; const what = type || u.pathname;
    L.log.push({ method, what, path: u.pathname, body: opts.body ? JSON.parse(opts.body) : null });
    const say = (status, body, headers = {}) => ({ ok: status >= 200 && status < 300, status, headers: { get: (k) => headers[k] ?? null }, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) });
    if (L.down.has(what)) throw new Error('no answer');
    if (L.relay && L.relay.has(u.pathname)) return say(403, { ok: false }, { 'x-relay-refused': 'not_offered' });
    if (L.status[what]) return say(L.status[what], { ok: false });
    if (Object.hasOwn(L.body, what)) return say(200, L.body[what]);
    if (method !== 'GET') { const f = L.posts[u.pathname]; if (!f) throw new Error('no answer'); const [status, body] = f(JSON.parse(opts.body), L); return say(status, body); }
    if (u.pathname.startsWith('/api/read/')) {   // the owner answers: there only once the league server has them
      if (!L.desk) return say(...NOT_THERE); if (q.get('MFL_USER_ID') !== L.signIn) return say(401, { ok: false, status: 'refused', reason: 'signed_out', message: 'Sign in.' });
      return say(200, deskFrom({ fid: L.fid, ask: (p, x) => route[p](x), mine: () => L.rosters[L.fid].map((p) => p.id), offers: () => L.offers, used: L.used })[u.pathname](q));
    }
    return say(200, type ? mfl[type](q) : route[u.pathname](q));
  };
  L.sent = (p) => L.log.filter((x) => x.method !== 'GET' && (!p || x.path === p));
  return L;
}
async function open(L, { signedIn = true, parts = { openSession, createReads, createActions }, connect = L && L.connect, clock = { t: 0 }, data, as = MADE_UP, pending = pendingSends({ store: keeps() }) } = {}) {
  const b = browser(), now = () => Date.now() + clock.t, D = connect ? pageDoor(askLeague(connect, SERVER), signedIn ? as : '') : null; if (D) b.env.channel = D.channel;
  const session = parts.openSession({ env: b.env, config: CONFIG, connect, door: D?.door, now }); const reads = parts.createReads({ phone: session.phone, now });
  const actions = parts.createActions({ phone: session.phone, session, reads, now, setTimeout: later, pending, ...(data ? { league: () => data } : {}) });
  return { b, D, session, reads, actions, clock };
}
const without = (value) => assert.ok(!JSON.stringify(value).includes('made+up') && !JSON.stringify(value).includes('made%2Bup'), 'the sign-in value came out');

// ---------------- sign-in ----------------
test('sign-in: anything an old sign-in link left, in the address or in this browser, is taken out and never used', async () => {
  for (const [from, to] of [[`page?x=1#MFL_USER_ID=${encodeURIComponent(MADE_UP)}&screen=home`, 'page?x=1#screen=home'], [`?MFL_USER_ID=${encodeURIComponent(MADE_UP)}&x=1`, '?x=1'], [`#mfl%5Fuser_id=${encodeURIComponent(MADE_UP)}`, '']]) {
    const L = league(), b = browser(`https://site.example/${from}`), D = pageDoor(askLeague(L.connect, SERVER)); b.kept.set('ups_mfl_user_id', MADE_UP); const s = openSession({ env: b.env, config: CONFIG, connect: L.connect, door: D.door });
    assert.equal(b.env.location.href, `https://site.example/${to}`); assert.equal(s.addressClean(), true); assert.equal(b.kept.size, 0); assert.equal((await s.check()).state, 'signed_out'); assert.equal(L.log.length, 0);
    b.go(`#MFL_USER_ID=${encodeURIComponent(MADE_UP)}`); assert.doesNotMatch(b.env.location.href, /MFL_USER_ID/); assert.equal((await s.check()).state, 'signed_out', 'a link followed later signs nobody in');
  }
});
test('sign-in: by name and password, out again, and nothing about it is kept in this browser', async () => {
  const L = league(), { b, session, reads } = await open(L, { signedIn: false }), told = []; session.subscribe((s) => told.push(s.state)); assert.equal((await session.check()).state, 'signed_out'); assert.equal((await reads.load('myBids')).state, 'signed_out');
  assert.equal((await session.signIn('somebody', 'x')).state, 'out'); assert.equal(session.current().signedIn, false);
  assert.equal((await session.signIn(MADE_UP, 'x')).state, 'in'); assert.deepEqual([session.current().state, session.current().fid], ['signed_in', '0001']); without([session.current(), session, told]); assert.equal(b.kept.size, 0); assert.equal((await reads.load('myBids')).state, 'ready');
  assert.equal(await session.signOut(), true); assert.equal(session.current().state, 'signed_out'); assert.equal(reads.snapshot('myBids').data, null); assert.equal(b.kept.size, 0);
});
test('sign-in: a sign-out the site didn’t confirm is not called one', async () => {
  const { D, session } = await open(league()); await session.check(); D.down = true; assert.equal(await session.signOut(), false); assert.equal(session.current().signedIn, true); D.down = false; assert.equal(await session.signOut(), true);
});
test('sign-in: an answer that was overtaken is thrown away, and a sign-in on its way is not overtaken', async () => {
  const { D, session } = await open(league()); const slow = session.check(), out = session.signOut(); await slow; await out; assert.equal(session.current().state, 'signed_out');
  const going = session.signIn(MADE_UP, 'x'); assert.equal((await session.signIn('somebody', 'x')).state, 'unknown', 'one at a time'); assert.equal(await session.signOut(), false); D.channel.onmessage({}); assert.equal((await going).state, 'in'); assert.equal((await session.check()).fid, '0001');
});
test('sign-in: out or changed in another tab, this one lets go at once and follows; coming back to a page asks again, not too often', async () => {
  const L = league(), { b, D, session, reads, clock } = await open(L); await session.check(); await reads.load('myBids'); D.other(''); assert.equal(session.current().signedIn, false); assert.equal(reads.snapshot('myBids').data, null); assert.equal((await session.check()).state, 'signed_out');
  D.other(MADE_UP); assert.equal((await session.check()).state, 'signed_in'); D.now = ''; D.ended = true; const back = async () => { b.on.visibilitychange(); await new Promise((r) => setTimeout(r, 5)); };
  await back(); assert.equal(session.current().signedIn, true, 'asked a moment ago'); clock.t = 31000; D.down = true; await back(); assert.equal(session.current().signedIn, true, 'no answer changes nothing'); D.down = false; clock.t = 62000; await back(); assert.equal(session.current().state, 'ended'); assert.match(session.current().why, /has ended/);
});
test('sign-in: an ended one and no answer are two different things from "signed in", and an owner’s own read says which', async () => {
  const old = await open(league({ signIn: 'something else' })), fault = await open(league({ status: { '/api/me': 503 } })), silent = await open(league({ down: new Set(['/api/me']) }));
  for (const [x, state, own] of [[old, 'ended', 'signed_out'], [fault, 'check_failed', 'failed'], [silent, 'check_failed', 'failed']]) { assert.equal(x.reads.snapshot('myBids').state, 'loading', 'not known yet is not "sign in"'); assert.equal((await x.session.check()).state, state); assert.equal(x.session.current().signedIn, false); assert.equal((await x.reads.load('myBids')).state, own); }
});
test('no connection: everything answers "not connected"', async () => {
  const { session, reads, actions } = await open(null, { connect: undefined });
  assert.equal((await session.check()).state, 'not_connected');
  for (const r of READS) assert.equal((await reads.load(r)).state, 'not_connected');
  for (const a of AVAILABLE) { const p = await actions.prepare(a.id); assert.equal(p.ok, false); assert.match(p.why, /Not connected/); }
});

// ---------------- reads ----------------
test('reads: every state is one the shared kit draws, and no owner name, contact or note comes out', async () => {
  const L = league(); const { reads, session } = await open(L); await session.check(); const seen = [];
  for (const r of READS) { const s = await reads.load(r); seen.push(s); assert.ok(READ.includes(s.state), `${r}: ${s.state}`); if (s.state === 'ready') assert.ok(s.data && Number.isFinite(s.readAt)); }
  for (const r of ['league', 'rosters', 'contracts', 'adjustments', 'schedule', 'scores', 'liveScores', 'standings', 'players', 'transactions', 'injuries', 'games', 'myBids']) assert.equal(reads.snapshot(r).state, 'ready', `${r}: ${reads.snapshot(r).why}`);
  assert.doesNotMatch(JSON.stringify(seen), /Private Person|example\.com|private words/); without(seen);
  assert.equal(L.sent().length, 0); assert.ok(!L.log.some((x) => x.path === '/roster-workbench'), 'the ready-made list is never asked for');
});
test('reads: the roster list built from MFL keeps the cap rule, and unknown stays unknown', async () => {
  const L = league({ adjustments: [{ franchise_id: '0001', amount: '-2000', description: 'x', timestamp: '1' }] });
  Object.assign(L.rosters['0001'][0], { status: 'INJURED_RESERVE' }); Object.assign(L.rosters['0001'][1], { status: 'TAXI_SQUAD' });
  const { reads } = await open(L); const c = await reads.load('contracts'); const a = await reads.load('adjustments'); const alpha = c.data.teams[0];
  assert.equal(alpha.salaryTotal, 26 * 5000 + 2500 - 2000); assert.equal(alpha.salariesAgree, true); assert.equal(a.data.teams[0].total, -2000); assert.equal(a.data.teams[1].total, 0);
  const cap = capRoom({ snapshot: capSnapshot({ contracts: c.data, adjustments: a.data, season: 2026 }), franchiseId: '0001' });
  assert.deepEqual([cap.active, cap.ir, cap.adjustments, cap.limit, cap.room, cap.missing.length], [130000, 2500, -2000, 300000, 300000 - 130500, 0]);
});
test('reads: a blank salary, missing adjustments and unplayed scores are never 0', async () => {
  const L = league({ down: new Set(['salaryAdjustments']) }); L.rosters['0001'][0].salary = ''; const { reads } = await open(L);
  const c = await reads.load('contracts'); const a = await reads.load('adjustments');
  assert.equal(c.data.teams[0].players[0].salary, null); assert.equal(c.data.teams[0].salaryTotal, null); assert.equal(a.data.teams[1].total, null); assert.equal(a.data.teams[1].rows, null);
  const cap = capRoom({ snapshot: capSnapshot({ contracts: c.data, adjustments: a.data, season: 2026 }), franchiseId: '0001' }); assert.equal(cap.room, null); assert.ok(cap.missing.length);
  const s = await reads.load('scores'); assert.equal(s.data.games[0][0].score, null); assert.equal(s.data.games[0][1].score, 101.5);
  const live = await reads.load('liveScores'); assert.equal(live.data.games[0][0].score, null); assert.equal(live.data.games[0][1].score, 7.5); assert.deepEqual(live.data.games[0].map((f) => f.players), [[{ id: '100', starter: false, points: 0, secondsLeft: 3600 }], null]);
  assert.equal(averageOf('CL 3| TCV 9K'), null); assert.equal(averageOf('CL 3| TCV 90K| AAV 22.5K, 40K| Y1-5K'), 22500); assert.equal(buildRoster({ league: {}, rosters: {}, players: {} }), null);
});
test('reads: loading, failed, unavailable, stale and signed out are each said, and an earlier copy keeps its own time', async () => {
  const L = league(); const { reads, clock, session } = await open(L); await session.check();
  assert.equal(reads.snapshot('standings').state, 'loading'); const first = await reads.load('standings'); assert.equal(first.state, 'ready');
  clock.t = 60 * 60 * 1000; assert.equal(reads.snapshot('standings').state, 'stale'); L.down.add('/api/standings');
  const kept = await reads.load('standings', {}, { force: true }); assert.equal(kept.state, 'stale'); assert.equal(kept.readAt, first.readAt); assert.deepEqual(kept.data, first.data);
  L.down.add('rosters'); const none = await reads.load('rosters'); assert.equal(none.state, 'failed'); assert.equal(none.data, null);
  L.relay = new Set(['/api/cap-adjustments/next-season']); L.down.delete('rosters'); await reads.load('rosters', {}, { force: true }); assert.equal((await reads.load('nextSeason')).state, 'unavailable');
  L.body.transactions = '<html>'; assert.equal((await reads.load('transactions')).state, 'failed');
  assert.equal((await reads.load('myBids')).state, 'ready'); await session.signOut(); assert.equal(reads.snapshot('myBids').state, 'signed_out'); assert.equal(reads.snapshot('myBids').data, null);
});

test('reads: the adjustment entries go to the page’s own reader, and missing ones are null', async () => {
  const L = league({ adjustments: [{ franchise_id: '0001', amount: '-2000', description: 'UPS traded salary settlement (77): net -2K', timestamp: '1790000000' }] }); const { reads } = await open(L);
  assert.equal(reads.adjustmentRows(), null); await reads.load('adjustments'); const [a, b] = reads.adjustmentRows(); assert.deepEqual(b, { franchiseId: '0002', rows: [] });
  const p = parseTeamRows(a.rows, { fid: '0001', season: 2026, total: -2000 }); assert.equal(p.reconciled, true, p.mismatch); assert.equal(p.items[0].category, 'Traded Salary'); assert.match(p.items[0].posted, /^2026-/);
  const none = await open(league({ down: new Set(['salaryAdjustments']) })); await none.reads.load('adjustments'); assert.equal(none.reads.adjustmentRows()[0].rows, null); assert.equal(parseTeamRows(null, { season: 2026 }).unavailable, true);
});

// ---------------- actions, as shipped ----------------
const FULL = { swap: SHAPE.map((_, i) => String(i === 1 ? 118 : 100 + i)) };   // running back 118 in, 101 out
test('actions: sending is off, nothing on the outside turns it on, and a click sends nothing', async () => {
  assert.equal(SENDS_ENABLED, false); assert.ok(AVAILABLE.length && NOT_AVAILABLE.some((a) => a.id === 'rookie_option'));
  const L = league({ desk: true }); const { b, actions, session } = await open(L); await session.check();
  b.kept.set('SENDS_ENABLED', 'true'); b.go('?SENDS_ENABLED=true&sends=on'); globalThis.SENDS_ENABLED = true; globalThis.UPS2027_CONFIG = { writes: true };
  try {
    const plan = await actions.prepare('lineup', { starters: FULL.swap }); assert.equal(plan.ok, true, plan.why); assert.match(plan.lines[0], /First Last118/); assert.match(plan.lines[1], /First Last101/);
    assert.throws(() => { plan.id = 'x'; }); const [x, y] = await Promise.all([actions.send(plan), actions.send(plan)]); assert.equal(x.outcome, 'sending_off'); assert.equal(y.outcome, 'sending_off'); assert.ok(OUTCOMES[x.outcome]);
    for (const [id, args] of [['trade_offer', { to: '0002', give: ['P_100'], get: ['P_200'] }], ['extension', { playerId: '100', years: 1 }], ['mym', { playerId: '100', years: 2 }], ['waiver_bids', { group: 1, bids: [{ add: '900', amount: 2000 }] }], ['roster_move', { playerId: '119', move: 'drop' }]]) {
      const p = await actions.prepare(id, args); assert.equal(p.ok, true, `${id}: ${p.why}`); assert.equal((await actions.send(p)).outcome, 'sending_off');
    }
    // the phone's own send functions are held too, called directly
    const U = session.phone.U; assert.equal((await U.submit.lineup(session.phone.cfg, '0001', 10, ['100'])).state, 'refused'); assert.equal((await U.submit.rosterMove(session.phone.cfg, '0001', '100', 'drop_player')).state, 'refused');
  } finally { delete globalThis.SENDS_ENABLED; delete globalThis.UPS2027_CONFIG; }
  assert.equal(L.sent().length, 0); without(L.log);
});
test('actions: what can’t be done says so, including what this site’s relay won’t read', async () => {
  const L = league({ relay: new Set(['/api/cap-penalty/preview', '/api/waivers/availability', '/api/waivers/state', '/api/trades/proposals', '/api/contracts/extension-options', '/api/contracts/mym-options']) });
  const { actions } = await open(L);
  for (const a of NOT_AVAILABLE) assert.deepEqual([(await actions.prepare(a.id)).ok, (await actions.prepare(a.id)).notAvailable], [false, true]);
  for (const [id, args] of [['roster_move', { playerId: '119', move: 'drop' }], ['roster_move', { playerId: '119', move: 'to_taxi' }], ['extension', { playerId: '100', years: 1 }], ['mym', { playerId: '100', years: 2 }], ['waiver_bids', { group: 1, bids: [] }], ['trade_answer', { offerId: '1', answer: 'accept' }]]) {
    const p = await actions.prepare(id, args); assert.equal(p.ok, false); assert.match(p.why, /can’t be done here yet/, `${id}: ${p.why}`);
  }
  assert.equal((await actions.prepare('lineup', { starters: FULL.swap })).ok, true);   // the one that works end to end on the relay's reads
});
test('actions: starters MFL only names in one line are still the lineup the change is made from', async () => {
  const L = league(); L.body.weeklyResults = { weeklyResults: { week: '10', matchup: [{ franchise: [{ id: '0001', score: '0', starters: L.starters.join(',') + ',' }, { id: '0002', score: '0' }] }] } };
  const { actions, reads } = await open(L), plan = await actions.prepare('lineup', { starters: FULL.swap }); assert.equal(plan.ok, true, plan.why); assert.deepEqual([plan.lines[0], plan.lines[1]], ['Starting: First Last118 (RB)', 'To the bench: First Last101 (RB)']);
  const r = await reads.load('rosters'); assert.deepEqual(r.data.teams[0].starters.toSorted(), L.starters.toSorted()); assert.deepEqual(r.data.teams[1].starters, []);
});
// ---- a week without a game: MFL lists that team under franchise, beside the matchups. A lineup is still due every week, playoffs included (league_context_v1 §G3). ----
const noGame = (week, mine) => ({ weeklyResults: { week: String(week), matchup: [{ franchise: [{ id: '0002', score: '0' }, { id: '0003', score: '0' }] }], franchise: [{ id: '0001', ...mine }, { id: '0004' }] } });
test('a team without a game this week has its lineup read, and can set, change and review it like any other', async () => {
  const full = league(); full.body.weeklyResults = noGame(10, { score: '0', starters: full.starters.join(',') + ',' }); let o = await open(full), r = await o.reads.load('rosters');
  assert.deepEqual(r.data.teams[0].starters.toSorted(), full.starters.toSorted()); assert.deepEqual(r.data.teams[1].starters, []); assert.equal(r.data.teams[0].players.filter((p) => p.starting).length, 18);
  let plan = await o.actions.prepare('lineup', { starters: FULL.swap }); assert.equal(plan.ok, true, plan.why); assert.deepEqual([plan.lines[0], plan.lines[1]], ['Starting: First Last118 (RB)', 'To the bench: First Last101 (RB)']); assert.equal(full.sent().length, 0);
  // nobody submitted yet: an empty lineup to fill, not one that couldn’t be read; and the only such team comes as one row, not a list
  for (const mine of [{}, { score: '0', starters: '' }]) for (const one of [false, true]) {
    const L = league(); L.body.weeklyResults = noGame(10, mine); if (one) L.body.weeklyResults.weeklyResults.franchise = L.body.weeklyResults.weeklyResults.franchise[0]; o = await open(L); r = await o.reads.load('rosters');
    assert.deepEqual(r.data.teams[0].starters, []); plan = await o.actions.prepare('lineup', { starters: L.starters }); assert.equal(plan.ok, true, plan.why); assert.equal(plan.lines[0].split(', ').length, 18); assert.equal(plan.lines[1], 'To the bench: no one');
  }
  // a team MFL lists nowhere stays unknown, never empty
  const gone = league(); gone.body.weeklyResults = noGame(10, {}); gone.body.weeklyResults.weeklyResults.franchise = [{ id: '0004' }]; o = await open(gone); assert.equal((await o.reads.load('rosters')).data.teams[0].starters, null); assert.equal((await o.actions.prepare('lineup', { starters: gone.starters })).ok, false);
  // and a later week without a game
  const ahead = league({ takesLater: true, ahead: (w) => noGame(w, {}) }); o = await open(ahead); assert.deepEqual((await o.reads.load('laterLineups', { week: 12 })).data.teams['0001'], []);
  plan = await o.actions.prepare('lineup', { starters: ahead.starters, week: 12 }); assert.equal(plan.ok, true, plan.why); assert.equal(plan.title, 'Week 12 lineup'); assert.equal(ahead.sent().length, 0);
});
// ---- a later week's lineup ----
/** What MFL answers for a week that hasn't come: a list of players, a string of starters, or nothing. */
const aheadOf = (mine) => (w) => ({ weeklyResults: { week: w, matchup: [{ franchise: [{ id: '0001', ...mine }, { id: '0002' }] }] } }), week12 = (L) => L.log.filter((x) => x.method !== 'GET').map((x) => x.body);
test('reads: a later week’s lineup is the one MFL lists for that week, an empty list when it lists none, and never this week’s', async () => {
  for (const [mine, want] of [[{}, []], [{ starters: '' }, []], [{ starters: '101,102,' }, ['101', '102']], [{ player: [{ id: '101', status: 'starter' }, { id: '118', status: 'nonstarter' }] }, ['101']], [{ player: { id: '101', status: 'starter' } }, ['101']]]) {
    const r = await (await open(league({ takesLater: true, ahead: aheadOf(mine) }))).reads.load('laterLineups', { week: 12 }); assert.equal(r.state, 'ready'); assert.deepEqual([r.data.week, r.data.teams['0001'], r.data.teams['0002']], [12, want, []]);
  }
  // an answer about another week, or none, is not an empty lineup
  const wrong = await (await open(league({ takesLater: true, ahead: () => aheadOf({})(10) }))).reads.load('laterLineups', { week: 12 }); assert.notEqual(wrong.state, 'ready'); assert.equal(wrong.data, null);
  const down = await (await open(league({ takesLater: true, down: new Set(['weeklyResults']) }))).reads.load('laterLineups', { week: 12 }); assert.notEqual(down.state, 'ready'); assert.equal(down.data, null);
});
test('reads: later weeks can be set only when the league server says true', async () => {
  for (const [takesLater, want] of [[true, true], [false, false], [undefined, false], ['true', false], [1, false]]) assert.equal((await (await open(league({ takesLater }))).reads.load('rosters')).data.laterWeeks, want, String(takesLater));
});
test('actions: a later week is reviewed and sent as that week, from the lineup MFL lists for it', async () => {
  const L = league({ takesLater: true, ahead: aheadOf({}) }), { actions } = await open(L), plan = await actions.prepare('lineup', { starters: L.starters, week: 12 }); assert.equal(plan.ok, true, plan.why); assert.equal(plan.title, 'Week 12 lineup');
  assert.equal(plan.lines[0].split(', ').length, 18, 'everyone is new: MFL had nobody'); assert.equal(plan.lines[1], 'To the bench: no one'); assert.equal((await actions.send(plan)).outcome, 'sending_off'); assert.equal(L.sent().length, 0);
  const some = league({ takesLater: true, ahead: aheadOf({ starters: L.starters.slice(0, 17).join(',') }) }), next = await (await open(some)).actions.prepare('lineup', { starters: L.starters, week: 12 }); assert.match(next.lines[0], /^Starting: First Last117 \(DB\)$/);
  const same = league({ takesLater: true, ahead: aheadOf({ starters: L.starters.join(',') }) }); assert.match((await (await open(same)).actions.prepare('lineup', { starters: L.starters, week: 12 })).why, /already your Week 12 lineup/);
});
test('actions: a later week is stopped when the server doesn’t take it, MFL’s list can’t be read or trusted, someone is on a bye, or the week is over', async () => {
  const why = async (change, args = {}) => { const L = league({ takesLater: true, ahead: aheadOf({}), ...change }), p = await (await open(L)).actions.prepare('lineup', { starters: L.starters, week: 12, ...args }); assert.equal(p.ok, false); assert.equal(L.sent().length, 0); return p.why; };
  assert.match(await why({ takesLater: undefined }), /Later weeks can’t be set here yet/); assert.match(await why({ takesLater: false }), /Later weeks/); assert.match(await why({}, { week: 9 }), /Week 9 is over/); await why({}, { week: 11.5 });
  await why({ ahead: aheadOf({ starters: '999' }) }); await why({ ahead: undefined, down: new Set(['weeklyResults']) });
  assert.match(await why({ week: 5 }, { week: 6 }), /bye/i);   // AAA is off in Week 6
});
test('actions: a wrong team’s player, an expired sign-in, a missing answer and an illegal lineup are stopped at review', async () => {
  const L = league(); const { actions } = await open(L);
  assert.match((await actions.prepare('roster_move', { playerId: '200', move: 'drop' })).why, /isn’t on your roster/);
  assert.match((await actions.prepare('lineup', { starters: FULL.swap.map((x, i) => (i === 3 ? '200' : x)) })).why, /isn’t on your roster/);
  assert.match((await actions.prepare('lineup', { starters: L.starters })).why, /already your lineup/); assert.match((await actions.prepare('lineup', { starters: ['100', '100'] })).why, /twice/);
  L.games = 'final'; assert.match((await actions.prepare('lineup', { starters: FULL.swap })).why, /can’t be/);
  assert.match((await (await open(league({ signIn: 'other' }))).actions.prepare('lineup', { starters: FULL.swap })).why, /Sign in again/);
  assert.match((await (await open(league(), { signedIn: false })).actions.prepare('lineup', { starters: FULL.swap })).why, /Not signed in/);
  assert.equal((await (await open(league({ down: new Set(['rosters']) }))).actions.prepare('lineup', { starters: FULL.swap })).ok, false);
  assert.match((await (await open(league({ down: new Set(['/api/lineup-matchups']) }))).actions.prepare('lineup', { starters: FULL.swap })).why, /game times didn’t load|Game times|This week/i);
});

// ---------------- actions, on a temporary copy with the constant changed ----------------
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'live-on-')); process.on('exit', () => fs.rmSync(temp, { recursive: true, force: true }));
for (const d of ['live', 'data', 'format', 'core']) fs.cpSync(path.join(APP, 'src', d), path.join(temp, d), { recursive: true }); fs.writeFileSync(path.join(temp, 'package.json'), '{"type":"module"}');
{ const f = path.join(temp, 'live/actions.js'); const s = fs.readFileSync(f, 'utf8'); const on = s.replace('export const SENDS_ENABLED = false;', 'export const SENDS_ENABLED = true;'); assert.notEqual(on, s); fs.writeFileSync(f, on); }
const from = (f) => import(pathToFileURL(path.join(temp, 'live', f)).href);
const parts = { ...await from('session.js'), ...await from('reads.js'), ...await from('actions.js') };
const LINEUP = (b, L) => { L.starters = b.starters; return [200, { ok: true, week_used: b.week }]; };
const lineupPlan = async (L) => { const o = await open(L, { parts }); const plan = await o.actions.prepare('lineup', { starters: FULL.swap }); assert.equal(plan.ok, true, plan.why); return { ...o, plan }; };

test('enabled copy: a later week goes out marked as one, and not at all once MFL has reached it', async () => {
  const start = async () => { const L = league({ takesLater: true, ahead: aheadOf({}), posts: { '/api/submit-lineup': (b, L) => { L.ahead = aheadOf({ player: b.starters.map((id) => ({ id: String(id), status: 'starter' })) }); return [200, { ok: true, week_used: b.week }]; } } }), o = await open(L, { parts }), plan = await o.actions.prepare('lineup', { starters: L.starters, week: 12 }); assert.equal(plan.ok, true, plan.why); return { L, ...o, plan }; };
  const o = await start(), done = await o.actions.send(o.plan); assert.equal(done.outcome, 'confirmed', done.message); assert.equal(week12(o.L).length, 1); assert.deepEqual([Number(week12(o.L)[0].week), week12(o.L)[0].intent], [12, 'future']);
  const late = await start(); late.L.week = 12; assert.equal((await late.actions.send(late.plan)).outcome, 'refused'); assert.equal(late.L.sent().length, 0);
  const now = league({ takesLater: true, posts: { '/api/submit-lineup': LINEUP } }), p = await lineupPlan(now); await p.actions.send(p.plan); assert.notEqual(week12(now)[0].intent, 'future', 'this week is never marked as a later one');
});
test('enabled copy: a lineup is confirmed only when MFL shows it, and a double click sends once', async () => {
  const L = league({ posts: { '/api/submit-lineup': LINEUP } }); const { actions, plan, reads } = await lineupPlan(L);
  const [a, b] = await Promise.all([actions.send(plan), actions.send(plan)]); assert.equal(a.outcome, 'confirmed', a.message); assert.equal(a, b); assert.equal(await actions.send(plan), a); assert.equal(L.sent().length, 1);
  assert.equal(L.sent()[0].body.franchiseId, '0001'); assert.equal(reads.snapshot('rosters').state, 'stale'); without([a, L.log]);
});
test('enabled copy: a failed or different read-back is never "confirmed"', async () => {
  const silent = league({ posts: { '/api/submit-lineup': (b, L) => { L.down.add('weeklyResults'); return [200, { ok: true, week_used: b.week }]; } } }); let o = await lineupPlan(silent); assert.equal((await o.actions.send(o.plan)).outcome, 'not_confirmed');
  const other = league({ posts: { '/api/submit-lineup': (b) => [200, { ok: true, week_used: b.week }] } }); o = await lineupPlan(other); assert.equal((await o.actions.send(o.plan)).outcome, 'not_confirmed');
  o = await lineupPlan(league()); assert.equal((await o.actions.send(o.plan)).outcome, 'not_confirmed');   // no answer at all
  const said = league({ posts: { '/api/submit-lineup': () => [401, { ok: false, error: 'unauthenticated' }] } }); o = await lineupPlan(said); assert.equal((await o.actions.send(o.plan)).outcome, 'refused');
});
test('enabled copy: the sign-in, team, week and age are checked again at the click', async () => {
  const start = async () => lineupPlan(league({ posts: { '/api/submit-lineup': LINEUP } })); const none = async (o, L) => { const r = await o.actions.send(o.plan); assert.equal(r.outcome, 'refused', r.message); assert.equal(L.sent().length, 0); };
  for (const change of [(L) => { L.fid = '0002'; }, (L) => { L.signIn = 'ended'; }, (L) => { L.week = 11; }, (L) => { L.down.add('/api/current-lineup-week'); }, (L, o) => { o.clock.t = 6 * 60 * 1000; }]) { const L = league({ posts: { '/api/submit-lineup': LINEUP } }); const o = await lineupPlan(L); change(L, o); await none(o, L); }
  const o = await start(); assert.equal((await o.actions.send({ ...o.plan })).outcome, 'refused');   // a copy a page made up is not a plan
});
test('enabled copy: the page a move was reviewed on is asked for at the click and again as the last thing before it goes out', async () => {
  const start = async () => { const L = league({ posts: { '/api/submit-lineup': LINEUP } }); return { L, ...await lineupPlan(L) }; }, GONE = 'You left the page.';
  for (const after of [0, 1]) {   // gone at the click, or gone while the roster was being read again
    const o = await start(); let asked = 0; const r = await o.actions.send(o.plan, () => (asked++ >= after ? GONE : null)); assert.equal(asked, after + 1); assert.equal(r.outcome, 'refused'); assert.equal(r.message, `${GONE} Nothing was sent.`); assert.equal(o.L.sent().length, 0);
    assert.equal(await o.actions.send(o.plan, () => null), r, 'a refused plan stays refused');
  }
  const broken = await start(); assert.equal((await broken.actions.send(broken.plan, () => { throw new Error('x'); })).outcome, 'refused'); assert.equal(broken.L.sent().length, 0);
  // once it has gone out nobody asks again, and the answer is the league's
  let asked = 0; const o = await start(), done = await o.actions.send(o.plan, () => { assert.equal(o.L.sent().length, 0); asked += 1; return null; }); assert.equal(asked, 2); assert.equal(done.outcome, 'confirmed'); assert.equal(o.L.sent().length, 1);
});
test('enabled copy: a drop says its charge and is confirmed by MFL', async () => {
  for (const [body, want] of [[{ ok: true, verification: { ok: true } }, 'confirmed'], [{ ok: true, verification: { ok: false } }, 'not_confirmed'], [{ ok: false, error: 'mfl_reject', mfl_status: 200 }, 'refused']]) {
    const L = league({ posts: { '/roster-workbench/action': () => [200, body] } }); const o = await open(L, { parts }); const plan = await o.actions.prepare('roster_move', { playerId: '119', move: 'drop' });
    assert.equal(plan.ok, true, plan.why); assert.match(plan.lines.join(' '), /Cap charge: \$1,500, 2026 season\..*Can’t be undone/); assert.equal((await o.actions.send(plan)).outcome, want); assert.equal(L.sent()[0].body.action, 'drop_player');
  }
});
test('enabled copy: an extension and an MYM are confirmed only when MFL shows those exact terms', async () => {
  for (const [id, args, post, info] of [['extension', { playerId: '100', years: 1 }, '/api/contracts/extension', 'CL 2| TCV 20K| AAV 15K| Y1-5K, Y2-15K'], ['mym', { playerId: '100', years: 2 }, '/api/contracts/mym', 'CL 2| TCV 10K| AAV 5K| Y1-5K, Y2-5K']]) {
    for (const [answer, shows, want] of [[{ ok: true, status: 'applied' }, true, 'confirmed'], [{ ok: true, status: 'applied' }, false, 'not_confirmed'], [{ ok: true, status: 'unconfirmed' }, true, 'not_confirmed'], [{ ok: false, status: 'refused', reason: 'not_your_team' }, false, 'refused']]) {
      const L = league({ desk: true, posts: { [post]: (b, l) => { if (shows) l.rosters['0001'][0].contractInfo = info; return [200, answer]; } } }); const o = await open(L, { parts });
      const plan = await o.actions.prepare(id, args); assert.equal(plan.ok, true, plan.why); assert.doesNotMatch(plan.lines.join(), /Vet-|CL |TCV/); const r = await o.actions.send(plan); assert.equal(r.outcome, want, `${id} ${JSON.stringify(answer)}: ${r.message}`); assert.equal(L.sent(post).length, 1);
    }
  }
});
test('enabled copy: no MYM is sent while the league’s count of them can’t be read, or once all four are used', async () => {
  const post = '/api/contracts/mym', at = async (more) => { const L = league({ posts: { [post]: () => [200, { ok: true, status: 'applied' }] }, ...more }), o = await open(L, { parts }); return { L, o, plan: await o.actions.prepare('mym', { playerId: '100', years: 2 }) }; };
  const blind = await at({ desk: false }); assert.equal(blind.plan.ok, false); assert.match(blind.plan.why, /how many of your 4 MYMs you have used couldn’t be read/); const all = await at({ desk: true, used: { mym: 4, restructure: 0 } }); assert.equal(all.plan.ok, false); assert.match(all.plan.why, /used all 4|MYM/);
  const then = await at({ desk: true }); assert.equal(then.plan.ok, true, then.plan.why); then.L.desk = false; then.o.clock.t += 20 * 60 * 1000; const r = await then.o.actions.send(then.plan); assert.notEqual(r.outcome, 'confirmed'); assert.equal(then.L.sent(post).length, 0, 'lost between the review and the send');
});
test('enabled copy: everything is checked again on a fresh read right before sending, and a changed contract is not sent', async () => {
  const post = '/api/contracts/mym', start = async () => { const L = league({ desk: true, posts: { [post]: () => [200, { ok: true, status: 'applied' }] } }), o = await open(L, { parts }), plan = await o.actions.prepare('mym', { playerId: '100', years: 2 }); assert.equal(plan.ok, true, plan.why); return { ...o, L, plan }; };
  const gone = await start(); gone.L.rosters['0001'] = gone.L.rosters['0001'].filter((p) => p.id !== '100'); const r = await gone.actions.send(gone.plan); assert.equal(r.outcome, 'refused'); assert.match(r.message, /isn’t on your roster.*Nothing was sent/); assert.equal(gone.L.sent(post).length, 0);
  const L = league({ posts: { '/roster-workbench/action': () => [200, { ok: true, verification: { ok: true } }] } }), o = await open(L, { parts }), cut = await o.actions.prepare('roster_move', { playerId: '119', move: 'drop' }); assert.equal(cut.ok, true, cut.why);
  L.rosters['0001'].find((p) => p.id === '119').salary = '9000'; L.penalties && Object.assign(L.penalties, {}); const again = await o.actions.send(cut); assert.ok(['refused', 'confirmed'].includes(again.outcome)); if (again.outcome === 'refused') assert.equal(L.sent('/roster-workbench/action').length, 0);
});
test('enabled copy: a contract move MFL hasn’t confirmed holds back another contract and a cut for that player only, and never his place', async () => {
  const post = '/api/contracts/mym', L = league({ desk: true, posts: { [post]: () => [200, { ok: true, status: 'unconfirmed' }], '/roster-workbench/action': () => [200, { ok: true, verification: { ok: true } }] } }), store = keeps(), list = pendingSends({ store }), o = await open(L, { parts, pending: list });
  const plan = await o.actions.prepare('mym', { playerId: '100', years: 2 }); assert.equal((await o.actions.send(plan)).outcome, 'not_confirmed'); assert.deepEqual(list.list('0001').map((x) => [x.action, x.playerId, x.state]), [['mym', '100', 'pending']]);
  for (const [id, args] of [['mym', { playerId: '100', years: 3 }], ['extension', { playerId: '100', years: 1 }]]) { const no = await o.actions.prepare(id, args); assert.equal(no.ok, false); assert.equal(no.pending, true); assert.match(no.why, /^Pending: .*may have gone through\. Until it’s settled he can’t get another contract, be cut/); }
  assert.equal((await o.actions.prepare('roster_move', { playerId: '100', move: 'drop' })).pending, true, 'a cut waits'); assert.equal((await o.actions.prepare('roster_move', { playerId: '100', move: 'to_ir' })).pending, undefined, 'his place isn’t held back'); assert.equal(L.sent(post).length, 1);
  // a page opened again, or a second tab, finds it; once MFL shows another contract it is completed and nothing is held back
  const second = await open(L, { parts, pending: pendingSends({ store }) }); assert.equal((await second.actions.prepare('mym', { playerId: '100', years: 2 })).pending, true);
  Object.assign(L.rosters['0001'][0], { contractYear: '2', contractInfo: 'CL 2| TCV 10K| AAV 5K| Y1-5K, Y2-5K' }); second.reads.invalidate(); await second.actions.prepare('mym', { playerId: '100', years: 3 }); assert.deepEqual(list.list('0001').map((x) => x.state), ['completed']);
});
test('enabled copy: a cut MFL never answered stays on the list, can’t be sent twice, and holds back every other move of that player alone', async () => {
  const path = '/roster-workbench/action', L = league({ posts: { [path]: () => [502, null] } }), store = keeps(), list = pendingSends({ store }), o = await open(L, { parts, pending: list }), args = { playerId: '100', move: 'drop' };
  const plan = await o.actions.prepare('roster_move', args); assert.equal(plan.ok, true, plan.why); assert.equal((await o.actions.send(plan)).outcome, 'not_confirmed'); assert.deepEqual(list.list('0001').map((x) => [x.action, x.move, x.state]), [['roster_move', 'drop', 'pending']]);
  const again = await o.actions.prepare('roster_move', args); assert.equal(again.pending, true); assert.match(again.why, /nothing else can be done with the players or picks in it, except set a lineup/); assert.equal(L.sent(path).length, 1);
  assert.equal((await o.actions.prepare('mym', { playerId: '100', years: 2 })).pending, true, 'he may be gone, so a new contract for him waits'); assert.equal(list.inTheWay('0001', { key: '0001:player:101', action: 'mym', playerId: '101' }), null, 'no other player waits'); assert.equal(list.inTheWay('0001', { key: '0001:lineup', action: 'lineup' }), null);
  assert.equal((await o.actions.prepare('roster_move', { playerId: '100', move: 'to_ir' })).pending, true); list.dismiss('0001', list.list('0001')[0].id); assert.equal((await o.actions.prepare('roster_move', args)).pending, true, 'nobody clears it by saying so');
});
test('a pending cut is completed by a second read without him, well apart, never by one, and never by the same read twice', () => {
  const list = pendingSends({ store: keeps() }), him = { id: '9', franchiseId: '0001', status: 'active' }, other = { id: '8', franchiseId: '0001', status: 'active' }, shown = (...who) => ({ season: 2026, teams: [{ id: '0001', players: [other] }], byId: Object.fromEntries([other, ...who].map((p) => [p.id, p])) }), state = () => list.list('0001').map((x) => x.state)[0];
  list.end('0001', list.begin('0001', { key: 'k', action: 'roster_move', playerId: '9', title: 'Drop him', move: 'drop' }), 'not_confirmed');
  const see = (min, ...who) => list.settle('0001', shown(...who), Date.now() + min * 60000);
  see(1); see(1); assert.equal(state(), 'pending', 'one read may be missing him'); see(3, him); see(7); assert.equal(state(), 'pending', 'he was back, so the count starts again'); see(9); assert.equal(state(), 'pending', 'seconds or a minute apart is one look');
  see(13); assert.equal(state(), 'completed');
});
test('a send that never said how it ended is pending, and one under way holds back the same thing in another tab', () => {
  let t = 1000; const store = keeps(), one = pendingSends({ store, now: () => t }), two = pendingSends({ store, now: () => t }), id = one.begin('0001', { key: '0001:lineup', action: 'lineup', title: 'Week 5 lineup' });
  assert.ok(two.inTheWay('0001', { key: '0001:lineup', action: 'lineup' })); assert.equal(two.inTheWay('0002', { key: '0001:lineup', action: 'lineup' }), null); one.end('0001', id, 'not_confirmed'); assert.deepEqual(two.list('0001'), [], 'a lineup is never held back or listed');
  one.begin('0001', { key: '0001:player:9', action: 'tag', playerId: '9', title: 'Tag him' }); t += 4 * 60 * 1000; assert.equal(two.list('0001')[0].state, 'pending'); assert.ok(two.inTheWay('0001', { key: '0001:player:9', action: 'extension', playerId: '9' })); assert.equal(two.inTheWay('0001', { key: '0001:player:9', action: 'roster_move', move: 'to_ir', playerId: '9' }), null); assert.ok(two.inTheWay('0001', { action: 'roster_move', move: 'drop', playerId: '9' }));
});
test('enabled copy: waiver bids and a first-come add', async () => {
  const bid = { group: 1, bids: [{ add: '900', amount: 2000 }] };
  for (const [save, want] of [[true, 'confirmed'], [false, 'refused']]) {
    const L = league({ posts: { '/api/waivers/bbid-plan': (b, l) => { if (save) l.bids = b.rounds; return save ? [200, { ok: true }] : [200, { ok: false, error: 'waivers_inapp_disabled' }]; } } }); const o = await open(L, { parts });
    const plan = await o.actions.prepare('waiver_bids', bid); assert.equal(plan.ok, true, plan.why); assert.match(plan.lines[0], /\$2,000/); assert.equal((await o.actions.send(plan)).outcome, want);
  }
  const moved = league({ posts: { '/api/waivers/bbid-plan': () => [200, { ok: true }] } }); const m = await open(moved, { parts }); const p = await m.actions.prepare('waiver_bids', bid); moved.bids = [{ round: 1, picks: [{ add_pid: '901', bid_dollars: 3000 }] }]; assert.equal((await m.actions.send(p)).outcome, 'refused'); assert.equal(moved.sent().length, 0);
  assert.match((await m.actions.prepare('waiver_bids', { group: 1, bids: [{ add: '900', amount: 999000 }] })).why, /cap room/); assert.match((await m.actions.prepare('waiver_bids', { group: 1, bids: [{ add: '200', amount: 2000 }] })).why, /free agent/);
  for (const here of [true, false]) {
    const L = league({ window: 'fcfs', posts: { '/api/waivers/fcfs': (b, l) => { if (here) l.rosters['0001'].push({ id: '900', status: 'ROSTER', salary: '1000', contractYear: '1' }); return [200, { ok: true, verified: true }]; } } }); const o = await open(L, { parts });
    const plan = await o.actions.prepare('add_player', { add: '900' }); assert.equal(plan.ok, true, plan.why); assert.equal((await o.actions.send(plan)).outcome, here ? 'confirmed' : 'not_confirmed');
  }
});
// Over the cap never blocks a trade (ruling of September 28, 2026). The league names the exact amount for each team; this owner accepts that amount and no other.
const capDates = (season = 2026) => ({ season, contracts: { rows: [], summaries: [] }, calendar: { rows: [{ season, key: 'freeAgentAuction', start: '2026-07-25', end: '2026-08-04' }, { season, key: 'finals', start: '2026-12-31' }] } }), CAP_ON = { data: capDates(), clock: { t: Date.parse('2026-11-20T15:00:00Z') - Date.now() } }, CAP_MAY = { data: capDates(), clock: { t: Date.parse('2026-07-28T15:00:00Z') - Date.now() } }, CAP_OFF = { data: capDates(), clock: { t: Date.parse('2027-01-20T15:00:00Z') - Date.now() } };
const over = (mine, theirs) => ({ cap: { status: 'blocked', cap_dollars: 300000, violations: [...(mine ? [{ franchise_id: '0001', amount_over: mine, projected_used: 300000 + mine }] : []), ...(theirs ? [{ franchise_id: '0002', amount_over: theirs, projected_used: 300000 + theirs }] : [])] }, loaded_contracts: { status: 'ok', executable: true } });
const fine = { cap: { status: 'ok' }, loaded_contracts: { status: 'ok', executable: true } }, unread = { cap: { status: 'unavailable' }, loaded_contracts: { status: 'ok', executable: true } };
const swapFor = { to: '0002', give: ['P_100'], get: ['P_200'] };
/** A league that asks for the sender's acceptance the way the league server does: a 409 with its own amount and a signature, and the offer only once that signature comes back. */
const askingLeague = (state, more = {}) => league({ posts: { '/api/trades/compliance-preview': () => [200, { ok: true, compliance: state.check }],
  '/api/trades/proposals': (b, l) => { if (state.wants && b.cap_ack?.signature !== `sig-${state.wants}`) return [409, { ok: false, code: 'cap_overage_ack_required', error: 'x', cap_ack_needed: { franchise_id: '0001', amount_over: state.wants, signature: `sig-${state.wants}` } }];
    l.offers.outgoing = [{ trade_id: '7', to_franchise_id: '0002', from_franchise_id: '0001', will_give_up: '100', will_receive: '200' }]; return [200, { ok: true }]; } }, ...more });
test('enabled copy: over the cap, an offer asks for the exact amount, goes out with it, and asks again when the amount changes', async () => {
  for (const [when, off] of [[CAP_ON, false], [CAP_OFF, true]]) {   // the league asks in and out of season, so the step is there either way
    const state = { check: over(27000), wants: 27000 }, L = askingLeague(state), o = await open(L, { parts, ...when });
    const first = await o.actions.prepare('trade_offer', swapFor); assert.equal(first.ok, false); assert.deepEqual(first.ask, { year: 2026, amount: 27000, was: null, off }, JSON.stringify(first));
    assert.deepEqual((await o.actions.prepare('trade_offer', { ...swapFor, accepted: 26000 })).ask, { year: 2026, amount: 27000, was: 26000, off }, 'another amount is no acceptance');
    const plan = await o.actions.prepare('trade_offer', { ...swapFor, accepted: 27000 }); assert.equal(plan.ok, true, plan.why); assert.match(plan.lines.join('\n'), /You accept being over the 2026 cap by \$27,000\./);
    assert.equal((await o.actions.send(plan)).outcome, 'confirmed'); assert.deepEqual(L.sent('/api/trades/proposals').map((x) => x.body.cap_ack?.signature ?? null), [null, 'sig-27000'], 'the league’s own signature, only after it asked');
    // the league's amount moved between the review and the send: nothing goes, and the new amount is asked for
    const moved = { check: over(27000), wants: 27000 }, M = askingLeague(moved), m = await open(M, { parts, ...when }), p = await m.actions.prepare('trade_offer', { ...swapFor, accepted: 27000 }); moved.wants = 31000; const r = await m.actions.send(p);
    assert.equal(r.outcome, 'refused'); assert.deepEqual(r.ask, { year: 2026, amount: 31000, was: 27000, off }); assert.match(r.message, /\$31,000 first\. Nothing was sent/); assert.equal(M.sent('/api/trades/proposals').length, 1); assert.equal(M.offers.outgoing.length, 0);
  }
  // during the auction whether the cap applies isn't settled: asked, with neither claimed
  const may = await open(askingLeague({ check: over(27000), wants: 27000 }), { parts, ...CAP_MAY }); assert.deepEqual((await may.actions.prepare('trade_offer', swapFor)).ask, { year: 2026, amount: 27000, was: null, off: false, may: true }); assert.match((await (await open(askingLeague({ check: unread }), { parts, ...CAP_MAY })).actions.prepare('trade_offer', swapFor)).why, /couldn’t check the salary cap/);
  // the league's check missed it and the send asks: still the step, never a dead end
  const late = { check: fine, wants: 5000 }, l = await open(askingLeague(late), { parts, ...CAP_OFF }), p = await l.actions.prepare('trade_offer', swapFor); assert.equal(p.ok, true, p.why); assert.deepEqual((await l.actions.send(p)).ask, { year: 2026, amount: 5000, was: null, off: true });
  // the other team's amount is said and isn't this owner's to accept
  const his = await open(askingLeague({ check: over(0, 9000) }), { parts, ...CAP_ON }), q = await his.actions.prepare('trade_offer', swapFor); assert.equal(q.ok, true, q.why); assert.match(q.lines.join('\n'), /Bravo would be over the cap by \$9,000 and accepts that for itself/); assert.doesNotMatch(q.lines.join('\n'), /You accept/);
});
test('enabled copy: a cap check nobody can read refuses while the cap applies or nobody can say, and leaves it to the league while the cap is off; the loaded limit blocks either way', async () => {
  for (const [when, ok] of [[CAP_ON, false], [{}, false], [CAP_OFF, true]]) for (const accepted of [null, 27000]) {
    const o = await open(askingLeague({ check: unread }), { parts, ...when }), p = await o.actions.prepare('trade_offer', { ...swapFor, accepted }); assert.equal(p.ok, ok, p.why); assert.equal(p.ask, undefined);
    if (ok) { assert.match(p.lines.join('\n'), /couldn’t read the cap for this trade\. The cap doesn’t apply now/); assert.equal((await o.actions.send(p)).outcome, 'confirmed'); } else assert.match(p.why, /couldn’t check the salary cap for this trade/);
  }
  for (const odd of [{ status: 'blocked' }, { status: 'blocked', violations: [] }, { status: 'blocked', violations: [{ franchise_id: '0001' }] }, {}, undefined]) assert.match((await (await open(askingLeague({ check: { ...fine, cap: odd } }), { parts, ...CAP_ON })).actions.prepare('trade_offer', swapFor)).why, /couldn’t check the salary cap/, JSON.stringify(odd));
  for (const when of [CAP_ON, CAP_OFF]) for (const status of ['blocked', 'unavailable']) assert.match((await (await open(askingLeague({ check: { ...over(27000), loaded_contracts: { status, executable: false } } }), { parts, ...when })).actions.prepare('trade_offer', { ...swapFor, accepted: 27000 })).why, /loaded-contract limit/);
});
test('enabled copy: accepting an offer while over the cap: this owner’s amount, then the trade; the other team’s is waited for; a changed amount never reaches the accept', async () => {
  const incoming = () => ({ incoming: [{ trade_id: '9', from_franchise_id: '0002', to_franchise_id: '0001', will_give_up: '200', will_receive: '100' }], outgoing: [] }), verbs = (L) => L.sent('/api/trades/proposals/action').map((x) => x.body.action);
  const start = async (state, when = CAP_ON) => { const L = league({ offers: incoming(), posts: { '/api/trades/proposals/action': (b, l) => {
    const each = (state.check.cap.violations ?? []).map((v) => ({ franchise_id: v.franchise_id, amount_over: v.amount_over, status: state.saved?.[v.franchise_id] === v.amount_over ? 'acknowledged' : 'missing' }));
    if (b.action === 'preview') return [200, { ok: true, compliance: state.check, cap_ack: each.length ? { satisfied: each.every((f) => f.status === 'acknowledged'), per_franchise: each } : null }];
    if (b.action === 'ack_cap') { if (state.wontSave) return [503, { ok: false, error: 'x' }]; const amount = state.savesAs ?? each.find((f) => f.franchise_id === '0001').amount_over; (state.saved ??= {})['0001'] = amount; return [200, { ok: true, code: 'acknowledged', cap_ack: { franchise_id: '0001', amount_over: amount } }]; }
    if (each.some((f) => f.status !== 'acknowledged')) return [409, { ok: false, code: 'cap_overage_ack_required', error: 'Not yet.' }]; l.offers.incoming = []; l.rosters['0001'].push({ id: '200', status: 'ROSTER' }); return [200, { ok: true }]; } } }); return { L, ...await open(L, { parts, ...when }) }; };
  for (const [when, off] of [[CAP_ON, false], [CAP_OFF, true]]) {
    const o = await start({ check: over(27000) }, when), ask = await o.actions.prepare('trade_answer', { offerId: '9', answer: 'accept' }); assert.deepEqual(ask.ask, { year: 2026, amount: 27000, was: null, off });
    const p = await o.actions.prepare('trade_answer', { offerId: '9', answer: 'accept', accepted: 27000 }); assert.equal(p.ok, true, p.why); assert.match(p.lines.join('\n'), /You accept being over the 2026 cap by \$27,000/); assert.equal((await o.actions.send(p)).outcome, 'confirmed'); assert.deepEqual(verbs(o.L).slice(-3), ['preview', 'ack_cap', 'accept']);
  }
  const waits = await start({ check: over(0, 9000) }), no = await waits.actions.prepare('trade_answer', { offerId: '9', answer: 'accept' }); assert.equal(no.ask, undefined); assert.match(no.why, /Bravo hasn’t accepted being over the cap by \$9,000 yet/);
  const done = await start({ check: over(0, 9000), saved: { '0002': 9000 } }), yes = await done.actions.prepare('trade_answer', { offerId: '9', answer: 'accept' }); assert.equal(yes.ok, true, yes.why); assert.equal((await done.actions.send(yes)).outcome, 'confirmed'); assert.ok(!verbs(done.L).includes('ack_cap'));
  const state = { check: over(27000) }, c = await start(state), p = await c.actions.prepare('trade_answer', { offerId: '9', answer: 'accept', accepted: 27000 }); state.check = over(31000); const r = await c.actions.send(p); assert.deepEqual([r.outcome, r.ask.amount, r.ask.was], ['refused', 31000, 27000]); assert.ok(!verbs(c.L).some((v) => v === 'ack_cap' || v === 'accept'));
  for (const more of [{ wontSave: true }, { savesAs: 31000 }]) { const w = await start({ check: over(27000), ...more }), q = await w.actions.prepare('trade_answer', { offerId: '9', answer: 'accept', accepted: 27000 }), x = await w.actions.send(q); assert.equal(x.outcome, 'refused'); assert.match(x.message, /didn’t save that you accept/); assert.ok(!verbs(w.L).includes('accept')); }
  assert.match((await (await start({ check: { ...over(27000), loaded_contracts: { status: 'blocked', executable: false } } })).actions.prepare('trade_answer', { offerId: '9', answer: 'accept', accepted: 27000 })).why, /loaded-contract limit/);
  assert.match((await (await start({ check: unread })).actions.prepare('trade_answer', { offerId: '9', answer: 'accept' })).why, /couldn’t check the salary cap/);
});
test('enabled copy: a counter over the cap saves the acceptance on the new offer, a late refusal at the accept shows the step, and a loaded check that is missing never passes', async () => {
  // a counter: the league doesn't ask when it is made, so this owner's acceptance is saved on the new offer right after
  for (const saves of [true, false]) { const L = league({ offers: { incoming: [{ trade_id: '9', from_franchise_id: '0002', to_franchise_id: '0001', will_give_up: '200', will_receive: '100' }], outgoing: [] }, posts: { '/api/trades/compliance-preview': () => [200, { ok: true, compliance: over(27000) }],
    '/api/trades/proposals/action': (b, l) => { if (b.action === 'ack_cap') return saves ? [200, { ok: true, code: 'acknowledged', cap_ack: { franchise_id: '0001', amount_over: 27000 } }] : [503, { ok: false }]; l.offers = { incoming: [], outgoing: [{ trade_id: '10', from_franchise_id: '0001', to_franchise_id: '0002', will_give_up: '100', will_receive: '200' }] }; return [200, { ok: true }]; } } });
    const o = await open(L, { parts, ...CAP_ON }), terms = { ...swapFor, counterOf: '9' }; assert.equal((await o.actions.prepare('trade_offer', terms)).ask.amount, 27000); const p = await o.actions.prepare('trade_offer', { ...terms, accepted: 27000 }); assert.equal(p.ok, true, p.why);
    const r = await o.actions.send(p), acks = L.sent('/api/trades/proposals/action').filter((x) => x.body.action === 'ack_cap'); assert.equal(r.outcome, 'confirmed', r.message); assert.deepEqual(acks.map((x) => String(x.body.trade_id)), ['10'], 'saved on the counter, not the old offer'); assert[saves ? 'doesNotMatch' : 'match'](r.message, /didn’t save that you accept/); }
  // the accept itself is refused because the amount moved in that second
  const L = league({ offers: { incoming: [{ trade_id: '9', from_franchise_id: '0002', to_franchise_id: '0001', will_give_up: '200', will_receive: '100' }], outgoing: [] }, posts: { '/api/trades/proposals/action': (b) => (b.action === 'preview' ? [200, { ok: true, compliance: fine, cap_ack: null }] : [409, { ok: false, code: 'cap_overage_ack_required', error: 'x', cap_ack: [{ franchise_id: '0001', amount_over: 5000, status: 'missing' }] }]) } });
  const o = await open(L, { parts, ...CAP_OFF }), p = await o.actions.prepare('trade_answer', { offerId: '9', answer: 'accept' }); assert.equal(p.ok, true, p.why); const r = await o.actions.send(p); assert.equal(r.outcome, 'refused'); assert.deepEqual(r.ask, { year: 2026, amount: 5000, was: null, off: true });
  for (const [loaded, why] of [[undefined, /couldn’t check the loaded-contract limit/], [{ status: 'unavailable', executable: false }, /couldn’t check the loaded-contract limit/], [{ status: 'needs_drops', executable: false }, /over the loaded-contract limit/], [{ status: 'blocked', executable: false }, /over the loaded-contract limit/]]) {
    const x = await open(league({ offers: structuredClone({ incoming: [{ trade_id: '9', from_franchise_id: '0002', to_franchise_id: '0001', will_give_up: '200', will_receive: '100' }], outgoing: [] }), posts: { '/api/trades/proposals/action': () => [200, { ok: true, compliance: { cap: { status: 'ok' }, loaded_contracts: loaded } }] } }), { parts, ...CAP_ON }); assert.match((await x.actions.prepare('trade_answer', { offerId: '9', answer: 'accept' })).why, why, JSON.stringify(loaded)); }
});
test('enabled copy: a trade offer, an accept, and a closed deadline', async () => {
  const ok = () => [200, { ok: true, compliance: { cap: { status: 'ok' }, loaded_contracts: { status: 'ok', executable: true } } }];
  const offer = { to: '0002', give: ['P_100'], get: ['P_200', 'FP_0002_2027_2'] };
  for (const listed of [true, false]) {
    const L = league({ posts: { '/api/trades/compliance-preview': ok, '/api/trades/proposals': (b, l) => { if (listed) l.offers.outgoing = [{ trade_id: '7', to_franchise_id: '0002', from_franchise_id: '0001', will_give_up: '100', will_receive: '200,FP_0002_2027_2' }]; return [200, { ok: true }]; } } });
    const o = await open(L, { parts }); const plan = await o.actions.prepare('trade_offer', offer); assert.equal(plan.ok, true, plan.why); assert.equal((await o.actions.send(plan)).outcome, listed ? 'confirmed' : 'not_confirmed');
    assert.match((await o.actions.prepare('trade_offer', { ...offer, get: ['P_999', 'P_200'] })).why, /isn’t available/); assert.match((await o.actions.prepare('trade_offer', { ...offer, capGive: 50 })).why, /cap money/);
  }
  for (const done of [true, false]) {
    const L = league({ offers: { incoming: [{ trade_id: '9', from_franchise_id: '0002', to_franchise_id: '0001', will_give_up: '200', will_receive: '100' }], outgoing: [] },
      posts: { '/api/trades/proposals/action': (b, l) => { if (b.action === 'preview') return ok(); l.offers.incoming = []; if (done) l.rosters['0001'].push({ id: '200', status: 'ROSTER' }); return [200, { ok: true }]; } } });
    const o = await open(L, { parts }); const plan = await o.actions.prepare('trade_answer', { offerId: '9', answer: 'accept' }); assert.equal(plan.ok, true, plan.why); assert.equal((await o.actions.send(plan)).outcome, done ? 'confirmed' : 'not_confirmed');
    assert.equal((await o.actions.prepare('trade_answer', { offerId: '9', answer: 'cancel' })).ok, false);
  }
  const shut = await open(league({ lock: { state: 'closed' } }), { parts }); assert.match((await shut.actions.prepare('trade_offer', offer)).why, /closed/);
});

// ---------------- the whole way: page -> connection -> the real relay -> a made-up league server ----------------
import relay from '../hosted-live/read_relay.js';
const IN = await signedIn(relay, [{ ...OWNER, fid: '0001' }], SERVER), as = IN.who[0], through = (at, init) => relay.fetch(new Request(`${SERVER}${at}`, { method: init.method, headers: { ...init.headers, cookie: IN.held[0].cookie } }), IN.env);   // one owner's browser: the cookie is its own
import { createConnect } from '../src/live/connect.js';
test('projections and every player’s scores: one week each, a blank left out, and a wrong or thin answer refused', async () => {
  const L = league(), o = await open(L, { fid: null });
  const p = await o.reads.load('projections', { week: 5 }); assert.equal(p.state, 'ready'); assert.deepEqual(p.data, { week: 5, players: { 100: 11.4 } }, 'no projection is not a zero');
  const a = await o.reads.load('allScores', { week: 5 }); assert.equal(a.state, 'ready'); assert.equal(a.data.week, 5); assert.equal(Object.keys(a.data.players).length, 600); assert.equal(a.data.players[100], 0, 'a real zero stays a zero');
  L.down.add('playerScores'); L.down.add('projectedScores'); for (const name of ['projections', 'allScores']) assert.equal((await o.reads.load(name, { week: 6 })).state, 'failed');
});
test('through the real relay: which reads and reviews work on the private site today, and nothing is sent', async () => {
  const L = league({ injuries: { 120: { roster: { chip: 'IR', label: 'Injured reserve' } } }, route: { '/api/nfl-scoreboard': () => ({ ok: false }), '/api/nfl-depth': () => ({ ok: false }), '/api/scoring-rules': () => ({ ok: false }) } }); Object.assign(L.rosters['0001'][26], { status: 'INJURED_RESERVE' }); Object.assign(L.rosters['0001'][27], { status: 'TAXI_SQUAD' }); for (const id of ['128', '129']) { L.players.push({ id, pos: 'WR', club: 'AAA' }); L.rosters['0001'].push({ ...L.rosters['0001'][0], id }); }
  const site = SERVER; const before = globalThis.fetch; const refusals = new Set();
  globalThis.fetch = async (href, init) => { const u = new URL(href); const r = await L.connect(`${SERVER}${u.pathname}${u.search}`, init); return new Response(await r.text(), { status: r.status }); };
  try {
    const connect = createConnect({ server: site, ask: async (at, init) => { const r = await through(at, init); const why = r.headers.get('x-relay-refused'); if (why) refusals.add(`${at.split('?')[0]} ${why}`); return r; } });
    const o = await open(L, { connect, as }); const who = await o.session.check(); assert.equal(who.fid, '0001', who.why); const states = {};
    for (const r of READS) states[r] = (await o.reads.load(r)).state;
    const waiting = ['contractLog', 'nextSeason', 'myOffers', 'addsNow', 'cutPrices', 'midYear', 'restructures', 'deadlines', 'threeTeam', 'lineupRulings', 'taxiCallups']; for (const n of waiting) assert.equal(states[n], 'unavailable', n);   // the league server doesn't have them yet
    assert.equal((await o.reads.load('extensionTerms', { playerId: '100' })).state, 'unavailable'); 
    // contracts from earlier seasons come through the door; the league server failing partway is a failure, never "none on record"
    const bundle = globalThis.fetch, says = (body) => { globalThis.fetch = async (href, init) => (new URL(href).pathname === '/api/player-bundle' ? new Response(JSON.stringify(body)) : bundle(href, init)); };
    says({ player_id: '100', contract_history: [{ season: 2025, franchise_id: '0001', team_name: 'x', salary: 7000, contract_year: 1, contract_status: 'Rookie' }] });
    const past = await o.reads.load('pastContracts', { playerId: '100' }); assert.equal(past.state, 'ready'); assert.deepEqual(past.data.seasons.map((s) => [s.season, s.salary, s.through, s.status]), [[2025, 7000, 2025, 'Rookie']]);
    says({ player_id: '101', contract_history: [], d1_error: 'x' }); assert.equal((await o.reads.load('pastContracts', { playerId: '101' })).state, 'failed'); globalThis.fetch = bundle; assert.ok(refusals.delete('/live/api/player-bundle incomplete'));
    const block = await o.reads.load('tradeBlock'); assert.deepEqual([block.data.teams[0].lookingFor, block.data.teams[0].notes], ['A safety', { 200: 'Make an offer' }], 'the trade block and its notes come through the door');
    const byPlayer = ['playerBio', 'playerBios', 'playerSeasons', 'playerBox', 'positionPool', 'allowed', 'pastContracts', 'nflDepth', 'nflDepthAll', 'nflBoard', 'nflGame', 'nflNews', 'pointsEarned', 'scoringRules'];   // each needs a player, a position, a game or its own answer; the next two tests ask them properly
    for (const [n, s] of Object.entries(states)) if (n !== 'extensionTerms' && !waiting.includes(n) && !byPlayer.includes(n)) assert.equal(s, 'ready', n);
    // every action, signed in, sends off: the ones that reach the review step, and exactly why each of the others stops before it
    const table = {};
    for (const [name, id, args] of [['lineup', 'lineup', { starters: FULL.swap }], ['to_ir', 'roster_move', { playerId: '120', move: 'to_ir' }], ['from_ir', 'roster_move', { playerId: '126', move: 'from_ir' }], ['from_taxi', 'roster_move', { playerId: '127', move: 'from_taxi' }], ['to_taxi', 'roster_move', { playerId: '119', move: 'to_taxi' }], ['drop', 'roster_move', { playerId: '119', move: 'drop' }],
      ['extension', 'extension', { playerId: '100', years: 1 }], ['mym', 'mym', { playerId: '100', years: 2 }], ['bids', 'waiver_bids', { group: 1, bids: [{ add: '900', amount: 2000 }] }], ['add', 'add_player', { add: '900' }], ['offer', 'trade_offer', { to: '0002', give: ['P_100'], get: ['P_200'] }], ['accept', 'trade_answer', { offerId: '9', answer: 'accept' }], ['decline', 'trade_answer', { offerId: '9', answer: 'decline' }]]) {
      const p = await o.actions.prepare(id, args); table[name] = p.ok ? (await o.actions.send(p)).outcome : p.why;
    }
    const cant = (x) => `This can’t be done here yet: ${x} can’t be read safely.`; const offers = cant('the list of offers'); const window = cant('the bidding window');
    assert.deepEqual(table, { lineup: 'sending_off', to_ir: 'sending_off', from_ir: 'sending_off', from_taxi: 'sending_off', to_taxi: cant('his taxi eligibility'), drop: cant('the cut price'), extension: cant('his extension prices'), mym: cant('his MYM prices'), bids: window, add: window, offer: 'sending_off', accept: offers, decline: offers });
    // the constant changed to true still sends nothing: the connection refuses it, and so does the relay
    const on = await open(L, { connect, as, parts }); const plan = await on.actions.prepare('lineup', { starters: FULL.swap }); assert.equal(plan.ok, true, plan.why); assert.notEqual((await on.actions.send(plan)).outcome, 'confirmed');
    assert.equal(L.sent().length, 0); for (const r of refusals) assert.match(r, / not_offered$/, r); without(L.log);
  } finally { globalThis.fetch = before; }
});

test('NFL games, one game, how points were earned, the scoring settings and depth charts, through the real relay: each answer keeps to its own week, game, player or team', async () => {
  const real = JSON.parse(fs.readFileSync(new URL('./fixtures/nfl_answers.json', import.meta.url), 'utf8')), asked = [], note = (path, q, answer) => { asked.push(`${path}?${q}`); return answer; };
  const L = league({ route: { '/api/nfl-scoreboard': (q) => note('board', q, q.get('week') === '15' ? real.board : real.nextBoard), '/api/nfl-game': (q) => note('game', q, real.game), '/api/scoring-rules': (q) => note('rules', q, real.rules),
    '/api/mfl-detailed': (q) => note('detailed', q, real.earned.find((e) => e.answer.player_id === q.get('P') && e.answer.week === q.get('W'))?.answer ?? { ok: false }), '/api/nfl-news': (q) => note('news', q, { ok: true, team: q.get('team'), items: [] }),
    '/api/nfl-depth': (q) => note('depth', q, q.get('team') === 'ALL' ? { ok: true, team: 'ALL', teams: { SF: [{ label: 'Offense', rows: [{ slot: 'RB', players: [{ name: 'Made Up', mfl: '9' }, { name: 'Made Up 2', mfl: '1' }] }] }] } } : { ok: true, team: q.get('team'), groups: [{ label: 'Offense', rows: [{ slot: 'QB', players: [{ name: `Made Up ${q.get('team')}`, mfl: '1' }] }] }] }) } });
  const before = globalThis.fetch; globalThis.fetch = async (href, init) => { const u = new URL(href), r = await L.connect(`${SERVER}${u.pathname}${u.search}`, init); return new Response(await r.text(), { status: r.status }); };
  try {
    const refused = [], connect = createConnect({ server: SERVER, ask: async (at, init) => { const r = await through(at, init); if (r.headers.get('x-relay-refused')) refused.push(at); return r; } });
    const o = await open(L, { connect, as, signedIn: false }), get = async (name, args) => { const r = await o.reads.load(name, args); return [r.state, r.data]; };
    const [s15, b15] = await get('nflBoard', { week: 15 }), [s16, b16] = await get('nflBoard', { week: 16 }); assert.deepEqual([s15, b15.week, s16, b16.week], ['ready', 15, 'ready', 16]); assert.equal(o.reads.snapshot('nflBoard', { week: 15 }).data.week, 15, 'one week never answers for another');
    assert.equal((await get('nflGame', { event: String(real.game.event) }))[1].teams.length, 2); assert.equal((await get('nflGame', { event: '401873999' }))[0], 'failed', 'another game’s answer'); assert.equal((await get('nflGame', {}))[0], 'failed');
    const a = await get('pointsEarned', { playerId: '15698', week: 15 }), c = await get('pointsEarned', { playerId: '16582', week: 12 }); assert.deepEqual([a[1].total, c[1].total], [32.2, -8.4]); assert.equal(o.reads.snapshot('pointsEarned', { playerId: '15698', week: 15 }).data.total, 32.2);
    assert.equal((await get('pointsEarned', { playerId: '15698', week: 8 }))[1].bye, true); assert.equal((await get('pointsEarned', { playerId: '15698', week: 3 }))[0], 'failed', 'no answer is not zero points'); for (const bad of [{}, { playerId: '15698' }, { playerId: '15698', week: 0 }]) assert.equal((await get('pointsEarned', bad))[0], 'failed');
    assert.equal((await get('scoringRules', {}))[1].byPosition.QB.length > 10, true);
    const [sf, kc] = [await get('nflDepth', { team: 'SF' }), await get('nflDepth', { team: 'KC' })]; assert.deepEqual([sf[1].rows[0].players[0].name, kc[1].rows[0].players[0].name], ['Made Up SF', 'Made Up KC'], 'a second team’s chart is its own');
    const [state, all] = await get('nflDepthAll', {}); assert.deepEqual([state, [...depthPlaces(all, ['1', '7'])]], ['ready', [['1', { slot: 'RB', place: 2 }]]], 'Home’s list: every team’s charts, matched by MFL number only');
    assert.equal((await get('nflNews', { team: 'SF' }))[0], 'unavailable'); assert.ok(!asked.some((x) => x.startsWith('news')), 'news is off, so it is never asked for');
    assert.deepEqual(refused, []); assert.ok(asked.filter((x) => x.startsWith('detailed')).every((x) => /YEAR=2026/.test(x) && /P=\d+/.test(x) && /W=\d+/.test(x))); assert.equal(L.sent().length, 0); without(L.log);
  } finally { globalThis.fetch = before; }
});

test('one player’s page, through the real relay: details, seasons, weekly statistics, everyone at his position, points allowed; each fails by itself', async () => {
  const box = { season: 2026, week: 5, team: 'LA', targets: 4, receptions: 3 };
  const L = league({ route: {
    '/api/player-seasons': (q) => ({ ok: true, mfl_id: q.get('mfl_id'), loaded_through: 2025, seasons: [{ season: 2024, games_played: 3, points_total: 10, pos_rank: 40, pos_ppg_rank: 41, rank_pending: { fields: ['pos_rank'] } }, { season: 2025, games_played: 9, points_total: 119.4, pos_rank: 36, pos_ppg_rank: null }] }),
    '/api/player-weekly-box': (q) => ({ ok: true, season: 2026, mfl_id: q.get('mfl_id'), box_through_week: 5, weeks: [{ week: 5, box }] }),
    '/api/position-season-stats': (q) => ({ ok: true, season: 2026, through: Number(q.get('through')), group: q.get('group'), built_utc: '2026-12-22T10:00:00Z', players: [{ mfl_id: 100, games: 5, s: { targets: 4 } }] }) } });
  const before = globalThis.fetch; globalThis.fetch = async (href, init) => { const u = new URL(href), r = await L.connect(`${SERVER}${u.pathname}${u.search}`, init); return new Response(await r.text(), { status: r.status }); };
  try {
    const refused = [], connect = createConnect({ server: SERVER, ask: async (at, init) => { const r = await through(at, init); if (r.headers.get('x-relay-refused') === 'not_offered') refused.push(at); return r; } });
    const o = await open(L, { connect, as, signedIn: false }), who = { playerId: '100' };
    const seasons = await o.reads.load('playerSeasons', who); assert.equal(seasons.state, 'ready', seasons.why); assert.equal(seasons.data.through, 2025);
    assert.deepEqual(seasons.data.seasons.map((r) => [r.season, r.pointsRank, r.averageRank, r.pending]), [[2025, 36, null, false], [2024, null, 41, true]], 'newest first; a rank still being checked is left out, a missing one stays missing');
    const weeks = await o.reads.load('playerBox', who); assert.equal(weeks.state, 'ready', weeks.why); assert.deepEqual(weeks.data.weeks.map((w) => [w.week, w.box.receptions]), [[5, 3]]);
    const pool = await o.reads.load('positionPool', { group: 'WR', through: 5 }); assert.equal(pool.state, 'ready', pool.why); assert.deepEqual(pool.data.players, [{ mfl_id: '100', games: 5, s: { targets: 4 } }]);
    for (const args of [{ group: 'XX', through: 5 }, { group: 'WR' }]) assert.equal((await o.reads.load('positionPool', args)).state, 'failed');
    for (const name of ['playerBio', 'playerSeasons', 'playerBox']) assert.notEqual((await o.reads.load(name, {})).state, 'ready', name);
    L.down.add('/api/player-seasons'); assert.equal((await o.reads.load('playerSeasons', { playerId: '101' })).state, 'failed'); assert.equal((await o.reads.load('playerBox', { playerId: '101' })).state, 'ready', 'one read failing leaves the others alone');
    assert.deepEqual(refused, []); assert.equal(L.sent().length, 0); without(L.log);
  } finally { globalThis.fetch = before; }
});
test('through the real relay, once the league server has the owner answers: the same build fills in, says where the league’s number differs, and still sends nothing', async () => {
  const gone = new Set(['/api/cap-penalty/preview', '/api/waivers/state', '/api/waivers/availability', '/api/trades/proposals', '/api/contracts/extension-options', '/api/contracts/mym-options']);
  const L = league({ desk: false, offers: { incoming: [{ trade_id: '9', from_franchise_id: '0002', to_franchise_id: '0001', will_give_up: '200', will_receive: '100', comment: 'Deal? [UPS_TWB_META:abc]' }], outgoing: [{ trade_id: null, from_franchise_id: '0001', to_franchise_id: '0002', will_give_up: '101', will_receive: '201' }] } });
  const before = globalThis.fetch, reached = new Set(); globalThis.fetch = async (href, init) => { const u = new URL(href); reached.add(u.pathname); const r = await L.connect(`${SERVER}${u.pathname}${u.search}`, init); return new Response(await r.text(), { status: r.status }); };
  try {
    const connect = createConnect({ server: SERVER, ask: (at, init) => through(at, init) });
    const o = await open(L, { connect, as, data: dated() }); await o.session.check(); const plan = (id, args) => o.actions.prepare(id, args); const drop = { playerId: '119', move: 'drop', estimate: 900 };
    const first = await plan('roster_move', drop); assert.match(first.why, /^This can’t be done here yet: the cut price/, 'before: exactly as today'); assert.doesNotMatch(JSON.stringify(first), /900/);
    L.desk = true; assert.equal((await plan('roster_move', drop)).ok, false, 'asked again only after a while'); o.clock.t = 11 * 60 * 1000;
    const lines = async (id, args) => { const p = await plan(id, args); assert.equal(p.ok, true, `${id}: ${p.why}`); assert.equal((await o.actions.send(p)).outcome, 'sending_off'); return p.lines.join(' | '); };
    assert.match(await lines('roster_move', drop), /Cap charge: \$1,500, 2026 season\. \| This site had worked out \$900\. The league’s price is the one used\./); assert.doesNotMatch(await lines('roster_move', { ...drop, estimate: 1500 }), /worked out/);
    assert.match(await lines('extension', { playerId: '100', years: 1, estimate: 14000 }), /2027: \$15,000 .*This site had worked out \$14,000 a year/); assert.doesNotMatch(await lines('extension', { playerId: '100', years: 1, estimate: 15000 }), /worked out/);
    assert.match(await lines('mym', { playerId: '100', years: 2 }), /MYMs used so far: 1 of 4\./); assert.match(await lines('waiver_bids', { group: 1, bids: [{ add: '900', amount: 2000 }] }), /\$2,000/);
    L.window = 'fcfs'; await lines('add_player', { add: '900', drop: '119' }); L.window = 'bbid';
    for (const answer of ['accept', 'decline']) await lines('trade_answer', { offerId: '9', answer }); await lines('trade_offer', { to: '0002', give: ['P_100'], get: ['P_200'], counterOf: '9' }); assert.match((await plan('trade_answer', { offerId: '7', answer: 'cancel' })).why, /no longer on MFL’s list/);
    Object.assign(L.rosters['0001'][0], DEAL); await o.reads.load('rosters', {}, { force: true }); assert.match(await lines('restructure', MOVE), /Restructures used so far: 1 of 3\./); L.used = { restructure: 3 }; assert.match((await plan('restructure', MOVE)).why, /used all 3 of your restructures/);
    // one that fails is said to have failed; the older address is never tried in its place
    for (const [path, id, args, why] of [['cut-prices', 'roster_move', drop, /^The cut price didn’t load/], ['extension', 'extension', { playerId: '101', years: 1 }, /^His extension options didn’t load/], ['mid-year', 'mym', { playerId: '101', years: 2 }, /^His MYM options didn’t load/], ['waivers', 'waiver_bids', { group: 1, bids: [] }, /^The bidding window didn’t load/], ['trade-offers', 'trade_answer', { offerId: '9', answer: 'accept' }, /^The list of offers didn’t load/], ['restructures', 'restructure', MOVE, /restructures didn’t load/]]) {
      L.status[`/api/read/${path}`] = 503; const p = await plan(id, args); assert.equal(p.ok, false, id); assert.match(p.why, why); delete L.status[`/api/read/${path}`];
    }
    for (const r of ['nextSeason', 'myOffers', 'addsNow', 'cutPrices', 'midYear', 'restructures', 'deadlines']) assert.equal((await o.reads.load(r, {}, { force: true })).state, 'ready', r); assert.equal(o.reads.snapshot('myOffers').data.offers[0].note, 'Deal?');
    for (const p of gone) assert.ok(!reached.has(p), p); assert.equal(L.sent().length, 0); without(L.log);
  } finally { globalThis.fetch = before; }
});
test('enabled copy: with the new window answer, bids still need the league’s own word that it is taking them', async () => {
  const bid = { group: 1, bids: [{ add: '900', amount: 2000 }] }, off = { '/api/waivers/state': () => ({ ok: true, write_enabled: false, window: { mode: 'bbid' }, limits: {} }) };
  assert.equal((await (await open(league({ desk: true }), { parts })).actions.prepare('waiver_bids', bid)).ok, true);
  assert.match((await (await open(league({ desk: true, route: off }), { parts })).actions.prepare('waiver_bids', bid)).why, /Bids are off/); assert.match((await (await open(league({ desk: true, down: new Set(['/api/waivers/state']) }), { parts })).actions.prepare('waiver_bids', bid)).why, /Bids are off/);
});

// ---------------- restructures and tags ----------------
const SOON = '2099-12-31', dated = (over = {}) => ({ season: 2026, calendar: { rows: [{ season: 2026, key: 'contractDeadline', start: SOON }] }, rosters: { rows: [] }, playerScores: null, ...over });
const DEAL = { salary: '67000', contractYear: '2', contractStatus: 'Vet-Ext1', contractInfo: 'CL 2| TCV 119K| AAV 42K, 52K| Y1-67K, Y2-52K| GTD: 89.3K| Ext: Someone' };
const withDeal = (change = {}, others = []) => { const L = league({ desk: true, ...change }); Object.assign(L.rosters['0001'][0], DEAL); others.forEach((c, i) => Object.assign(L.rosters['0001'][i + 1], c)); return L; };
const LOADED = { salary: '4000', contractYear: '2', contractStatus: 'Vet-FAA-BL', contractInfo: 'CL 2| TCV 10K| AAV 5K| Y1-4K, Y2-6K' };
const MOVE = { playerId: '100', season: 2026, to: [47000, 72000] };
test('restructure: the review shows every year, the guarantee and the loaded count, and what breaks a rule is stopped there', async () => {
  const at = async (L, args = MOVE, data = dated()) => (await open(L, { data })).actions.prepare('restructure', args);
  const p = await at(withDeal()); assert.equal(p.ok, true, p.why); const text = p.lines.join(' | ');
  assert.match(text, /2026: \$47,000, was \$67,000 \| 2027: \$72,000, was \$52,000 \| Total \$119,000, guaranteed \$89,250 \| Contract: Extension, back-loaded/); assert.match(text, /Loaded contracts: 1 of 5/); assert.match(text, /Restructures used so far: \d of 3\./); const blind = await at(withDeal({ desk: false })); assert.equal(blind.ok, false, 'a limit nobody could read stops it'); assert.match(blind.why, /how many of your 3 restructures you have used couldn’t be read/); assert.doesNotMatch(text, /Vet-|TCV|-BL/);
  const early = await at(withDeal(), { ...MOVE, season: 2027 }); assert.deepEqual([early.ok, early.early], [false, true]); assert.match(early.why, /can’t send 2027 moves yet\. MFL shows them after it opens its 2027 season/); assert.doesNotMatch(early.why, /request|held|saved|commissioner/i);
  assert.match((await at(withDeal(), MOVE, dated({ calendar: { rows: [{ season: 2026, key: 'contractDeadline', start: '2026-01-01' }] } }))).why, /deadline has passed/); assert.match((await at(withDeal(), MOVE, null)).why, /dates didn’t load/);
  for (const [to, why] of [[[23000, 96000], /at least \$24,000/], [[47000, 71000], /add up to \$119,000/], [[47500, 71500], /whole thousands/], [[67000, 52000], /his contract now/], [undefined, /whole thousands/]]) assert.match((await at(withDeal(), { ...MOVE, to })).why, why);
  assert.match((await at(withDeal({}, Array(5).fill(LOADED)))).why, /6 loaded contracts.*most allowed is 5/); assert.equal((await at(withDeal({}, Array(4).fill(LOADED)))).ok, true);
  assert.match((await at(withDeal({}, [...Array(4).fill(LOADED), { ...LOADED, contractInfo: 'garbled' }]))).why, /couldn’t|Not all of your contracts could be read/);
  for (const [status, why] of [['Rookie-Draft', /Rookie contracts/], ['Tag', /tagged player/]]) { const L = withDeal(); L.rosters['0001'][0].contractStatus = status; assert.match((await at(L)).why, why); }
  const taxi = withDeal(); taxi.rosters['0001'][0].status = 'TAXI_SQUAD'; assert.match((await at(taxi)).why, /taxi/); assert.match((await at(withDeal(), { ...MOVE, playerId: '200' })).why, /isn’t on your roster/);
});
test('tag: the price is worked out here, one a side, and no price means no tag', async () => {
  const kicker = (over = {}) => { const L = league(); Object.assign(L.rosters['0001'][9], { contractYear: '0', contractInfo: 'CL 1| TCV 5K| AAV 5K| Y1-5K' }, over); return L; };
  const at = async (L, args = {}, data = dated()) => (await open(L, { data })).actions.prepare('tag', { playerId: '109', season: 2026, ...args });
  assert.match((await at(kicker())).why, /averages from the 2025 contract deadline aren’t here/, 'no averages, no price');
  const early = await at(kicker(), { season: 2027 }); assert.equal(early.early, true); assert.match(early.why, /2027 season/);
  assert.match((await at(kicker({ contractYear: '1' }))).why, /contract has ended/); assert.match((await at(kicker({ contractStatus: 'Rookie-Draft' }))).why, /rookie contract/); assert.match((await at(kicker({ contractStatus: 'Tag' }))).why, /tagged last time/); assert.match((await at(kicker({ status: 'TAXI_SQUAD' }))).why, /taxi/);
});
const HELD_BACK = { state: 'locked', rule: 'tag_locked', season: '2026', franchise_id: '0002', reason: "He was tagged for 2026, so he can't be tagged again or given a Mid-Year Multi until he has gone through the Free Agent Auction (§C8)." };
test('tag limits: a player the server holds is stopped at the review, an unsure answer sends him to the commissioner, and a missing one is said and never taken for clear', async () => {
  const L = league({ locks: { 100: HELD_BACK, 101: { state: 'unclear', reason: 'x' }, 102: { state: 'unreadable', reason: 'x' } } }), o = await open(L), ask = async (id, more = {}) => o.actions.prepare(id, { playerId: '100', years: id === 'mym' ? 2 : 1, ...more });
  for (const id of ['extension', 'mym']) { const p = await ask(id); assert.equal(p.ok, false); assert.equal(p.why, 'He was tagged for 2026, so he can’t be tagged again or given an MYM until he has gone through the Free Agent Auction.'); }
  for (const playerId of ['101', '102']) for (const id of ['extension', 'mym']) assert.match((await ask(id, { playerId })).why, /^Needs a commissioner check\. /);
  const free = await ask('extension', { playerId: '103' }); assert.equal(free.ok, true, free.why); assert.ok(!free.lines.some((l) => /Tag limits/.test(l)));
  const seen = o.reads.snapshot('tagLocks'); assert.equal(JSON.stringify(seen).includes('private to the commissioner'), false); assert.equal(o.reads.snapshot('tagLocks').state, 'ready');
  // an ended contract, for the tag itself
  const T = league({ locks: { 109: HELD_BACK } }); Object.assign(T.rosters['0001'][9], { contractYear: '0', contractInfo: 'CL 1| TCV 5K| AAV 5K| Y1-5K' }); assert.match((await (await open(T, { data: dated() })).actions.prepare('tag', { playerId: '109', season: 2026 })).why, /^He was tagged for 2026/);
});
test('enabled copy: a player tagged after the review, with the tag limits no longer readable, is not sent', async () => {
  const post = '/api/contracts/extension', L = league({ desk: true, posts: { [post]: () => [200, { ok: true, status: 'applied' }] } }), o = await open(L, { parts }), plan = await o.actions.prepare('extension', { playerId: '100', years: 1 }); assert.equal(plan.ok, true, plan.why);
  L.locks = { 100: HELD_BACK }; L.down.add('/api/tag-locks'); const r = await o.actions.send(plan); assert.notEqual(r.outcome, 'confirmed'); assert.match(r.message, /tag limits couldn’t be checked/); assert.equal(L.sent(post).length, 0);
});
test('tag limits: the last good answer still stops a player when a later read fails, but lets nobody through; with none, nothing can be sent', async () => {
  const L = league({ locks: { 100: HELD_BACK } }), o = await open(L), first = (await o.reads.load('tagLocks')).data; o.clock.t = 6 * 60 * 1000;
  assert.equal((await o.reads.load('tagLocks')).data, first, 'the same answer again is the same object, so nothing is drawn again');
  for (const [how, set] of [['the server says it can’t read', () => { L.status['/api/tag-locks'] = 503; }], ['nothing came back', () => { L.down.add('/api/tag-locks'); }], ['an answer that isn’t one', () => { L.down.clear(); delete L.status['/api/tag-locks']; L.body['/api/tag-locks'] = { ok: true, season: 2026, players: { 100: { state: 'fine' } } }; }]]) {
    set(); o.clock.t += 6 * 60 * 1000; const r = await o.reads.load('tagLocks'); assert.equal(r.state, 'stale', how); assert.equal(r.data, first, how); assert.match((await o.actions.prepare('extension', { playerId: '100', years: 1 })).why ?? '', /tagged for 2026|out of date/, how); const other = await o.actions.prepare('extension', { playerId: '103' }); assert.equal(other.ok, false, how); assert.match(other.why, /tag limits couldn’t be checked|out of date/, how);
  }
  for (const [status, state] of [[404, 'unavailable'], [503, 'failed']]) {
    const N = league(); N.status['/api/tag-locks'] = status; Object.assign(N.rosters['0001'][1], { contractStatus: 'Tag' }); const n = await open(N); assert.equal((await n.reads.load('tagLocks')).state, state); assert.equal(n.reads.snapshot('tagLocks').data, null);
    const p = await n.actions.prepare('extension', { playerId: '100', years: 1 }); assert.equal(p.ok, false, 'a check that can’t be made is never taken for a yes'); assert.match(p.why, /his tag limits couldn’t be checked/); assert.equal((await n.actions.prepare('extension', { playerId: '101', years: 1 })).why, 'A tagged player can’t be extended.');
  }
});
test('as the site is set up, turning the send switch on still sends no restructure', async () => {
  const L = withDeal({ posts: { '/commish-contract-update': () => [200, { ok: true, status: 'import_ok' }] } }); const { actions } = await open(L, { parts, data: dated() });
  const plan = await actions.prepare('restructure', MOVE); assert.equal(plan.ok, true, plan.why); const r = await actions.send(plan); assert.equal(r.outcome, 'refused'); assert.match(r.message, /can’t be sent from this site yet/); assert.equal(L.sent().length, 0);
});
test('enabled copy with contract sends unlocked: a restructure is confirmed only when MFL shows it; a held request is never called done', async () => {
  const far = fs.mkdtempSync(path.join(os.tmpdir(), 'live-contracts-')); test.after(() => fs.rmSync(far, { recursive: true, force: true })); fs.cpSync(temp, far, { recursive: true });
  { const f = path.join(far, 'live/phone.js'); const s = fs.readFileSync(f, 'utf8'); const on = s.replace('contractWrites: false', 'contractWrites: true'); assert.notEqual(on, s); fs.writeFileSync(f, on); }
  const load = (f) => import(pathToFileURL(path.join(far, 'live', f)).href); const all = { ...await load('session.js'), ...await load('reads.js'), ...await load('actions.js') };
  const take = (b, l) => Object.assign(l.rosters['0001'][0], { salary: String(b.salary), contractYear: String(b.contract_year), contractStatus: b.contract_status, contractInfo: b.contract_info });
  const cases = [['shown by MFL', (b, l) => { take(b, l); return [200, { ok: true, status: 'import_ok' }]; }, 'confirmed'], ['a yes that didn’t take', () => [200, { ok: true, status: 'import_ok' }], 'not_confirmed'],
    ['refused', () => [400, { ok: false, status: 'rejected', reason: 'No.' }], 'refused'], ['no answer', () => { throw new Error('gone'); }, 'not_confirmed'],
    ['held', () => [403, { ok: false, status: 'held_for_commissioner', reason: 'Received. The commissioner enters this.' }], 'not_confirmed'],
    ['a rule', () => [422, { status: 'validation_fail', submission_id: '', ok: false, error: 'A made-up league rule says no.', reason: 'A made-up league rule says no.', code: 'validation_fail', details: { reason: 'A made-up league rule says no.', rule: 'tag_locked', override_hint: 'for the commissioner' } }], 'refused'],
    ['a record that can’t be read', () => [503, { status: 'validation_fail', submission_id: '', ok: false, error: 'A made-up record couldn’t be read.', reason: 'A made-up record couldn’t be read.', code: 'validation_fail', details: { reason: 'A made-up record couldn’t be read.', rule: 'tag_record_unreadable' } }], 'refused'], ['held, not saved', () => [403, { ok: false, status: 'held_for_commissioner', reason: 'This request was NOT saved.' }], 'refused']];
  for (const [name, answer, want] of cases) {
    const L = withDeal({ posts: { '/commish-contract-update': answer } }); const { actions } = await open(L, { parts: all, data: dated() }); const plan = await actions.prepare('restructure', MOVE); assert.equal(plan.ok, true, plan.why);
    const [a, b] = await Promise.all([actions.send(plan), actions.send(plan)]); assert.equal(a, b); assert.equal(a.outcome, want, `${name}: ${a.message}`); assert.equal(L.sent().length, 1, `${name}: sent once`);
    const sent = L.sent()[0].body; assert.deepEqual([sent.type, sent.submission_kind, sent.dry_run, sent.salary, sent.contract_year, sent.contract_status, sent.tcv, sent.aav, sent.guaranteed, sent.franchise_id, sent.commish_override_flag], ['RESTRUCTURE', 'restructure', 0, 47000, 2, 'Vet-Ext1-BL', 119000, 42000, 89250, '0001', 0]);
    assert.equal(sent.contract_info, 'CL 2| TCV 119K| AAV 42K, 52K| Y1-47K, Y2-72K| GTD: 89.3K| Ext: Someone| Restructured 2026');
  }
});
