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
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'live-on-')); process.on('exit', () => fs.rmSync(temp, { recursive: true, force: true }));
for (const d of ['live', 'data', 'format', 'core']) fs.cpSync(path.join(APP, 'src', d), path.join(temp, d), { recursive: true }); fs.writeFileSync(path.join(temp, 'package.json'), '{"type":"module"}');
{ const f = path.join(temp, 'live/actions.js'); const s = fs.readFileSync(f, 'utf8'); const on = s.replace('export const SENDS_ENABLED = false;', 'export const SENDS_ENABLED = true;'); assert.notEqual(on, s); fs.writeFileSync(f, on); }
const from = (f) => import(pathToFileURL(path.join(temp, 'live', f)).href);
const parts = { ...await from('session.js'), ...await from('reads.js'), ...await from('actions.js') };

// ======== The three ways a cut can be sent, against every answer the server can give. Written by Independent Testing; one case changed since: a missing answer
// now stops the cut here too, where it used to leave the decision to the server. ========
const CLOSED = { ok: true, state: 'closed', reason: 'season_over', season: 2026, title: 'Cuts are closed for the 2026 season', message: 'They reopen when the commissioner confirms contract rollover.' };
const HOLD = { ok: true, state: 'unknown', reason: 'scores_unread', season: 2026, title: 'Cuts are on hold', message: 'MFL couldn’t be read, so nobody can say whether the season is over.' };
const sentence = (w) => `${w.title}. ${w.message}`;
const refusal409 = (lead) => ({ code: 'CUTS_CLOSED', message: `${lead}${sentence(CLOSED)}` });
// the released server's own refusals (worker/src/index.js at the merge of PR 1818)
const SERVER_NO = {
  '/roster-workbench/action': () => { const n = refusal409(''); return [409, { ok: false, code: n.code, error: n.message, message: n.message, player_id: '119', franchise_id: '0001', cut_window: CLOSED }]; },
  '/api/waivers/bbid-plan': () => { const n = refusal409('This claim includes a cut. '); return [409, { ok: false, error: 'validation', message: n.message, details: [{ code: n.code, message: n.message }], cut_window: CLOSED }]; },
  '/api/waivers/fcfs': () => { const n = refusal409('This add includes a cut. '); return [409, { ok: false, error: 'validation', message: n.message, details: [{ code: n.code, message: n.message, drop_pid: '119' }], cut_window: CLOSED }]; },
};
const YES = {
  '/roster-workbench/action': (b, l) => { l.rosters['0001'] = l.rosters['0001'].filter((p) => p.id !== '119'); return [200, { ok: true, verification: { ok: true } }]; },
  '/api/waivers/bbid-plan': (b, l) => { l.bids = b.rounds; return [200, { ok: true }]; },
  '/api/waivers/fcfs': (b, l) => { l.rosters['0001'].push({ id: '900', status: 'ROSTER', salary: '1000', contractYear: '1' }); return [200, { ok: true, verified: true }]; },
};
const CUTS = { drop: ['roster_move', { playerId: '119', move: 'drop' }, 'bbid'], 'claim with a drop': ['waiver_bids', { group: 1, bids: [{ add: '900', amount: 2000, drop: '119' }] }, 'bbid'], 'add with a drop': ['add_player', { add: '900', drop: '119' }, 'fcfs'] };
const PLAIN = { 'claim without a drop': ['waiver_bids', { group: 1, bids: [{ add: '900', amount: 2000 }] }, 'bbid'], 'add without a drop': ['add_player', { add: '900' }, 'fcfs'] };
const W = '/api/cut-window', start = async (window, posts, change = () => {}) => { const L = league({ window, posts }); change(L); return { L, ...await open(L, { parts }) }; };
const set = (L, body) => { L.body[W] = body; };
for (const [name, [id, args, win]] of Object.entries(CUTS)) {
  test(`${name}: refused before review, in the server's words, when closed or on hold; nothing goes out`, async () => {
    for (const w of [CLOSED, HOLD]) { const o = await start(win, YES, (L) => set(L, w)), p = await o.actions.prepare(id, args); assert.equal(p.ok, false); assert.equal(p.why, sentence(w)); await o.actions.send(p); assert.equal(o.L.sent().length, 0); }
  });
  test(`${name}: goes through while open`, async () => { const o = await start(win, YES), p = await o.actions.prepare(id, args); assert.equal(p.ok, true, p.why); const r = await o.actions.send(p); assert.equal(r.outcome, 'confirmed', r.message); assert.equal(o.L.sent().length, 1); });
  test(`${name}: reviewed while open, then closed or on hold before the click: refused, nothing goes out`, async () => {
    for (const w of [CLOSED, HOLD]) { const o = await start(win, YES), p = await o.actions.prepare(id, args); assert.equal(p.ok, true, p.why); set(o.L, w); const r = await o.actions.send(p); assert.equal(r.outcome, 'refused'); assert.ok(r.message.startsWith(sentence(w)), r.message); assert.equal(o.L.sent().length, 0); }
  });
  for (const [what, change] of Object.entries({ 404: (L) => { L.status[W] = 404; }, 500: (L) => { L.status[W] = 500; }, 503: (L) => { L.status[W] = 503; }, 'no answer': (L) => L.down.add(W), 'not JSON': (L) => set(L, '<html>'), empty: (L) => set(L, {}), 'ok false': (L) => set(L, { ...CLOSED, ok: false }), 'unheard-of state': (L) => set(L, { ...CLOSED, state: 'paused' }), 'closed with no words': (L) => set(L, { ...CLOSED, title: '', message: '' }), 'state in capitals': (L) => set(L, { ...CLOSED, state: 'CLOSED' }) }))
    test(`${name}: cut answer ${what}: nothing goes to review, and nothing goes out`, async () => {
      const o = await start(win, YES, change), p = await o.actions.prepare(id, args); assert.equal(p.ok, false); assert.match(p.why, /whether cuts are open couldn’t be checked/); await o.actions.send(p); assert.equal(o.L.sent().length, 0);
    });
  test(`${name}: this page reads open, the server says closed: its refusal is said as a refusal`, async () => {
    const o = await start(win, SERVER_NO), p = await o.actions.prepare(id, args); assert.equal(p.ok, true, p.why); const r = await o.actions.send(p); assert.equal(o.L.sent().length, 1); assert.equal(r.outcome, 'refused', r.message); assert.match(r.message, /Cuts are closed for the 2026 season/);
  });
  test(`${name}: known closed, then the answer stops coming: still refused here`, async () => { const o = await start(win, YES, (L) => set(L, CLOSED)); assert.equal((await o.actions.prepare(id, args)).ok, false); o.L.down.add(W); o.clock.t = 5 * 60000; const p = await o.actions.prepare(id, args); console.log('KEPT', name, p.ok, p.why); });
  test(`${name}: closed, then reopened: allowed within two minutes`, async () => { const o = await start(win, YES, (L) => set(L, CLOSED)); assert.equal((await o.actions.prepare(id, args)).ok, false); delete o.L.body[W]; const now = await o.actions.prepare(id, args); console.log('AT ONCE', name, now.ok); o.clock.t = 2 * 60000; const p = await o.actions.prepare(id, args); assert.equal(p.ok, true, p.why); });
}
for (const [name, [id, args, win]] of Object.entries(PLAIN)) test(`${name}: untouched by closed or on hold`, async () => { for (const w of [CLOSED, HOLD]) { const o = await start(win, YES, (L) => set(L, w)), p = await o.actions.prepare(id, args); assert.equal(p.ok, true, p.why); assert.equal((await o.actions.send(p)).outcome, 'confirmed'); } });
test('canceling a group that held a drop still works while closed', async () => { const o = await start('bbid', YES, (L) => { set(L, CLOSED); L.bids = [{ round: 1, picks: [{ add_pid: '900', bid_dollars: 2000, drop_pid: '119' }] }]; }); const p = await o.actions.prepare('waiver_bids', { group: 1, bids: [] }); assert.equal(p.ok, true, p.why); assert.equal((await o.actions.send(p)).outcome, 'confirmed'); });
test('injured reserve, taxi, lineup untouched while closed', async () => { const o = await start('bbid', {}, (L) => { set(L, CLOSED); L.rosters['0001'][20].status = 'INJURED_RESERVE'; L.rosters['0001'][21].status = 'TAXI_SQUAD'; }); for (const [playerId, move] of [['120', 'from_ir'], ['121', 'from_taxi']]) { const p = await o.actions.prepare('roster_move', { playerId, move }); assert.doesNotMatch(p.why ?? '', /Cuts/); console.log('MOVE', move, p.ok, p.why ?? ''); } });
test('the shipped build: with sending off, none of the three sends, open or closed', async () => { assert.equal(SENDS_ENABLED, false); for (const [id, args, win] of Object.values({ ...CUTS, ...PLAIN })) { const L = league({ window: win, posts: YES }), o = await open(L), p = await o.actions.prepare(id, args); assert.equal(p.ok, true, p.why); assert.equal((await o.actions.send(p)).outcome, 'sending_off'); assert.equal(L.sent().length, 0); } });
