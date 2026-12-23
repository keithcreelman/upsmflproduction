// The live sign-in, reads and actions, against a made-up league only. No request leaves this file, no real sign-in is used, and no player or owner is real.
// The enabled path is tested on a temporary copy of src/live whose one constant is changed; the shipped files stay off (the first actions test proves it).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { APP } from './lib/files.mjs';
import { openSession } from '../src/live/session.js';
import { createReads, READS, capSnapshot } from '../src/live/reads.js';
import { createActions, SENDS_ENABLED, AVAILABLE, NOT_AVAILABLE } from '../src/live/actions.js';
import { buildRoster, averageOf } from '../src/live/roster_source.js';
import { READ, OUTCOMES } from '../src/components/kit/kit.js';
import { capRoom } from '../src/data/cap_room.js';
import { parseTeamRows } from '../src/data/cap_adjustments.js';

const SERVER = 'https://league.example'; const CONFIG = { workerBase: SERVER, leagueId: '74598', season: '2026' };
const MADE_UP = 'made+up/value==';
const later = (fn, ms) => { const t = setTimeout(fn, ms); t.unref(); return t; };

// ---- a made-up browser ----
function browser(href = 'https://site.example/') {
  const kept = new Map(); const on = {}; let at = new URL(href);
  const env = { location: { get href() { return at.href; } }, history: { replaceState: (a, b, to) => { at = new URL(to, at); } }, crypto: globalThis.crypto,
    localStorage: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) }, addEventListener: (k, f) => { on[k] = f; } };
  return { env, kept, go: (to) => { at = new URL(to, at); on.hashchange?.(); } };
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
    nflByeWeeks: () => ({ nflByeWeeks: { team: [{ id: 'AAA', bye_week: '6' }, { id: 'BBB', bye_week: '7' }] } }),
    weeklyResults: (q) => ({ weeklyResults: { week: q.get('W'), matchup: [{ franchise: [{ id: '0001', score: '0', starters: L.starters.join(','), player: L.starters.map((id) => ({ id, status: 'starter', score: '' })) }, { id: '0002', score: '101.5', result: 'W', player: [{ id: '200', status: 'starter', score: '12.5' }] }] }] } }),
    liveScoring: (q) => ({ liveScoring: { week: q.get('W'), matchup: [{ franchise: [{ id: '0001', score: '0', gameSecondsRemaining: '64800', players: { player: [{ id: '100', score: '0', gameSecondsRemaining: '3600' }] } }, { id: '0002', score: '7.5', gameSecondsRemaining: '1000' }] }] } }),
    transactions: () => ({ transactions: { transaction: [{ type: 'TRADE', timestamp: '1', comments: 'private words', franchise: '0001' }] } }),
    schedule: () => ({ schedule: { weeklySchedule: [{ week: '1', matchup: [{ franchise: [{ id: '0001' }, { id: '0002' }] }] }] } }),
    freeAgents: () => ({ freeAgents: { leagueUnit: { player: [{ id: '900' }] } } }),
  };
  const route = {
    '/api/me': (q) => (q.get('MFL_USER_ID') === L.signIn ? { configured: true, franchise_id: L.fid, franchise_name: 'Alpha' } : { configured: false }),
    '/api/current-lineup-week': () => ({ ok: true, week: L.week, source: 'live_scoring' }),
    '/api/lineup-matchups': (q) => ({ ok: true, week: Number(q.get('W')), season: { latestFinalWeek: 9, lastCompleteWeek: 9 }, matchups: { AAA: { opp: 'BBB', isHome: true, kickoff, status: L.games }, BBB: { opp: 'AAA', kickoff, status: 'scheduled' } } }),
    '/api/player-status': () => ({ ok: true, season: 2026, players: L.injuries || {}, mapped_mfl_ids: [], report_feed: {}, roster_feed: { ok: true }, mfl_feed: {} }),
    '/api/standings': () => ({ ok: true, rows: [{ franchise_id: '0001', owner_name: 'Private Person', h2h_w: 5 }] }),
    '/api/league-events': () => ({ ok: true, events: [{ event: 'contract_deadline', date: '2026-01-01' }], trade_lock: L.lock || { state: 'none' } }),
    '/api/franchise-assets': (q) => ({ players: L.rosters[q.get('fid')].map((p) => ({ player_id: p.id, display: `First Last${p.id}`, position: 'WR', salary: p.salary, taxi: false })), future_picks: [{ original_fid: q.get('fid'), year: 2027, round: 2, display: '2027 Round 2' }] }),
    '/api/cap-penalty/preview': () => ({ ok: true, season: '2026', charge: { ok: true, applies_to_season: 2026 }, players: Object.fromEntries(L.players.map((p) => [p.id, { penalty: 1500 }])) }),
    '/api/waivers/state': () => ({ ok: true, write_enabled: true, window: { mode: L.window || 'bbid' }, limits: { known: true, roster_size: 30, max_rounds: 8, bbid_minimum: 1000, bbid_increment: 1000 } }),
    '/api/waivers/availability': () => ({ ok: true, next_run_unix: kickoff, players: { 900: { code: L.window === 'fcfs' ? 'available_now' : 'waivers', badge: 'Waivers', headline: 'On waivers' } } }),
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
    return say(200, type ? mfl[type](q) : route[u.pathname](q));
  };
  L.sent = (p) => L.log.filter((x) => x.method !== 'GET' && (!p || x.path === p));
  return L;
}
async function open(L, { signedIn = true, parts = { openSession, createReads, createActions }, connect = L && L.connect, clock = { t: 0 } } = {}) {
  const b = browser(signedIn ? `https://site.example/#MFL_USER_ID=${encodeURIComponent(MADE_UP)}` : undefined); const now = () => Date.now() + clock.t;
  const session = parts.openSession({ env: b.env, config: CONFIG, connect, now }); const reads = parts.createReads({ phone: session.phone, now });
  const actions = parts.createActions({ phone: session.phone, session, reads, now, setTimeout: later });
  return { b, session, reads, actions, clock };
}
const without = (value) => assert.ok(!JSON.stringify(value).includes('made+up') && !JSON.stringify(value).includes('made%2Bup'), 'the sign-in value came out');

// ---------------- sign-in ----------------
test('sign-in: taken from the address fragment, kept as the phone keeps it, and gone from the address at once', async () => {
  const L = league(); const b = browser(`https://site.example/page?x=1#MFL_USER_ID=${encodeURIComponent(MADE_UP)}&screen=home`);
  const s = openSession({ env: b.env, config: CONFIG, connect: L.connect });
  assert.equal(b.env.location.href, 'https://site.example/page?x=1#screen=home'); assert.equal(s.addressClean(), true); assert.equal(b.kept.get('ups_mfl_user_id'), MADE_UP);
  const who = await s.check(); assert.equal(who.state, 'signed_in'); assert.equal(who.fid, '0001'); assert.equal(who.name, 'Alpha'); without([who, s.current(), s]);
  s.signOut(); assert.equal(b.kept.size, 0); assert.equal(s.current().state, 'signed_out'); assert.equal((await s.check()).state, 'signed_out');
});
test('sign-in: one in the query is thrown away, not used', async () => {
  const L = league(); const b = browser(`https://site.example/?MFL_USER_ID=${encodeURIComponent(MADE_UP)}&x=1`); const s = openSession({ env: b.env, config: CONFIG, connect: L.connect });
  assert.equal(b.env.location.href, 'https://site.example/?x=1'); assert.equal(b.kept.size, 0); assert.equal((await s.check()).state, 'signed_out'); assert.equal(L.log.length, 0);
});
test('sign-in: a link followed while the page is open is taken the same way, and an overtaken answer is thrown away', async () => {
  const L = league(); const { b, session } = await open(L, { signedIn: false });
  b.go(`#MFL_USER_ID=${encodeURIComponent(MADE_UP)}`); assert.equal(b.env.location.href, 'https://site.example/'); assert.equal((await session.check()).fid, '0001');
  const slow = session.check(); session.signOut(); await slow; assert.equal(session.current().state, 'signed_out');
});
test('sign-in: an expired one, a server fault and no answer are three different things from "signed in"', async () => {
  const old = await open(league({ signIn: 'something else' })); assert.equal((await old.session.check()).state, 'no_team');
  const fault = await open(league({ status: { '/api/me': 503 } })); assert.equal((await fault.session.check()).state, 'check_failed');
  const silent = await open(league({ down: new Set(['/api/me']) })); assert.equal((await silent.session.check()).state, 'check_failed');
  for (const x of [old, fault, silent]) assert.equal(x.session.current().signedIn, false);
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
  const live = await reads.load('liveScores'); assert.equal(live.data.games[0][0].score, null); assert.equal(live.data.games[0][1].score, 7.5);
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
  assert.equal((await reads.load('myBids')).state, 'ready'); session.signOut(); assert.equal(reads.snapshot('myBids').state, 'signed_out'); assert.equal(reads.snapshot('myBids').data, null);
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
  assert.equal(SENDS_ENABLED, false); assert.ok(AVAILABLE.length && NOT_AVAILABLE.some((a) => a.id === 'restructure') && NOT_AVAILABLE.some((a) => a.id === 'tag'));
  const L = league(); const { b, actions, session } = await open(L); await session.check();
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
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'live-on-')); test.after(() => fs.rmSync(temp, { recursive: true, force: true }));
fs.cpSync(path.join(APP, 'src/live'), path.join(temp, 'live'), { recursive: true }); fs.writeFileSync(path.join(temp, 'package.json'), '{"type":"module"}');
{ const f = path.join(temp, 'live/actions.js'); const s = fs.readFileSync(f, 'utf8'); const on = s.replace('export const SENDS_ENABLED = false;', 'export const SENDS_ENABLED = true;'); assert.notEqual(on, s); fs.writeFileSync(f, on); }
const from = (f) => import(pathToFileURL(path.join(temp, 'live', f)).href);
const parts = { ...await from('session.js'), ...await from('reads.js'), ...await from('actions.js') };
const LINEUP = (b, L) => { L.starters = b.starters; return [200, { ok: true, week_used: b.week }]; };
const lineupPlan = async (L) => { const o = await open(L, { parts }); const plan = await o.actions.prepare('lineup', { starters: FULL.swap }); assert.equal(plan.ok, true, plan.why); return { ...o, plan }; };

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
test('enabled copy: a drop says its charge and is confirmed by MFL', async () => {
  for (const [body, want] of [[{ ok: true, verification: { ok: true } }, 'confirmed'], [{ ok: true, verification: { ok: false } }, 'not_confirmed'], [{ ok: false, error: 'mfl_reject', mfl_status: 200 }, 'refused']]) {
    const L = league({ posts: { '/roster-workbench/action': () => [200, body] } }); const o = await open(L, { parts }); const plan = await o.actions.prepare('roster_move', { playerId: '119', move: 'drop' });
    assert.equal(plan.ok, true, plan.why); assert.match(plan.lines.join(' '), /Cap charge: \$1,500, 2026 season\..*Can’t be undone/); assert.equal((await o.actions.send(plan)).outcome, want); assert.equal(L.sent()[0].body.action, 'drop_player');
  }
});
test('enabled copy: an extension and an MYM are confirmed only when MFL shows those exact terms', async () => {
  for (const [id, args, post, info] of [['extension', { playerId: '100', years: 1 }, '/api/contracts/extension', 'CL 2| TCV 20K| AAV 15K| Y1-5K, Y2-15K'], ['mym', { playerId: '100', years: 2 }, '/api/contracts/mym', 'CL 2| TCV 10K| AAV 5K| Y1-5K, Y2-5K']]) {
    for (const [answer, shows, want] of [[{ ok: true, status: 'applied' }, true, 'confirmed'], [{ ok: true, status: 'applied' }, false, 'not_confirmed'], [{ ok: true, status: 'unconfirmed' }, true, 'not_confirmed'], [{ ok: false, status: 'refused', reason: 'not_your_team' }, false, 'refused']]) {
      const L = league({ posts: { [post]: (b, l) => { if (shows) l.rosters['0001'][0].contractInfo = info; return [200, answer]; } } }); const o = await open(L, { parts });
      const plan = await o.actions.prepare(id, args); assert.equal(plan.ok, true, plan.why); assert.doesNotMatch(plan.lines.join(), /Vet-|CL |TCV/); const r = await o.actions.send(plan); assert.equal(r.outcome, want, `${id} ${JSON.stringify(answer)}: ${r.message}`); assert.equal(L.sent(post).length, 1);
    }
  }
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
import { createConnect } from '../src/live/connect.js';
test('through the real relay: which reads and reviews work on the private site today, and nothing is sent', async () => {
  const L = league({ injuries: { 120: { roster: { chip: 'IR', label: 'Injured reserve' } } } }); Object.assign(L.rosters['0001'][26], { status: 'INJURED_RESERVE' }); Object.assign(L.rosters['0001'][27], { status: 'TAXI_SQUAD' }); for (const id of ['128', '129']) { L.players.push({ id, pos: 'WR', club: 'AAA' }); L.rosters['0001'].push({ ...L.rosters['0001'][0], id }); }
  const site = SERVER; const before = globalThis.fetch; const refusals = new Set();
  globalThis.fetch = async (href, init) => { const u = new URL(href); const r = await L.connect(`${SERVER}${u.pathname}${u.search}`, init); return new Response(await r.text(), { status: r.status }); };
  try {
    const connect = createConnect({ server: site, ask: async (at, init) => { const r = await relay.fetch(new Request(`${site}${at}`, { method: init.method, headers: init.headers })); const why = r.headers.get('x-relay-refused'); if (why) refusals.add(`${at.split('?')[0]} ${why}`); return r; } });
    const o = await open(L, { connect }); const who = await o.session.check(); assert.equal(who.fid, '0001', who.why); const states = {};
    for (const r of READS) states[r] = (await o.reads.load(r)).state;
    const { nextSeason, ...rest } = states; assert.equal(nextSeason, 'unavailable'); assert.deepEqual([...new Set(Object.values(rest))], ['ready'], JSON.stringify(states));
    // every action, signed in, sends off: the ones that reach the review step, and exactly why each of the others stops before it
    const table = {};
    for (const [name, id, args] of [['lineup', 'lineup', { starters: FULL.swap }], ['to_ir', 'roster_move', { playerId: '120', move: 'to_ir' }], ['from_ir', 'roster_move', { playerId: '126', move: 'from_ir' }], ['from_taxi', 'roster_move', { playerId: '127', move: 'from_taxi' }], ['to_taxi', 'roster_move', { playerId: '119', move: 'to_taxi' }], ['drop', 'roster_move', { playerId: '119', move: 'drop' }],
      ['extension', 'extension', { playerId: '100', years: 1 }], ['mym', 'mym', { playerId: '100', years: 2 }], ['bids', 'waiver_bids', { group: 1, bids: [{ add: '900', amount: 2000 }] }], ['add', 'add_player', { add: '900' }], ['offer', 'trade_offer', { to: '0002', give: ['P_100'], get: ['P_200'] }], ['accept', 'trade_answer', { offerId: '9', answer: 'accept' }], ['decline', 'trade_answer', { offerId: '9', answer: 'decline' }]]) {
      const p = await o.actions.prepare(id, args); table[name] = p.ok ? (await o.actions.send(p)).outcome : p.why;
    }
    const cant = (x) => `This can’t be done here yet: ${x} can’t be read safely.`; const offers = cant('the list of offers'); const window = cant('the bidding window');
    assert.deepEqual(table, { lineup: 'sending_off', to_ir: 'sending_off', from_ir: 'sending_off', from_taxi: 'sending_off', to_taxi: cant('his taxi eligibility'), drop: cant('the cut price'), extension: cant('his extension prices'), mym: cant('his MYM prices'), bids: window, add: window, offer: 'sending_off', accept: offers, decline: offers });
    // the constant changed to true still sends nothing: the connection refuses it, and so does the relay
    const on = await open(L, { connect, parts }); const plan = await on.actions.prepare('lineup', { starters: FULL.swap }); assert.equal(plan.ok, true, plan.why); assert.notEqual((await on.actions.send(plan)).outcome, 'confirmed');
    assert.equal(L.sent().length, 0); for (const r of refusals) assert.match(r, / not_offered$/, r); without(L.log);
  } finally { globalThis.fetch = before; }
});
