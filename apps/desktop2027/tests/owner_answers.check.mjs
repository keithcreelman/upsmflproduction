// The league's own answers about the signed-in owner's team (src/live/answers.js): each read in every state, what the pages do with them, and the reviews
// built on them. The answers are ones the server module really gave to made-up teams (tests/lib/desktop_answers.json). No request leaves this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openSession } from '../src/live/session.js';
import { createReads, READS } from '../src/live/reads.js';
import { ANSWERS } from '../src/live/answers.js';
import { ANSWERED, body, DESK, NOT_THERE } from './lib/desktop_answers.mjs';
import { setLeagueAnswers, leagueAnswer, leagueCut } from '../src/data/league_answers.js';
import { officeTeam, extensionPrice } from '../src/data/cap_team.js';
import { chargesFor } from '../src/components/front_office/league_facts.js';

const SERVER = 'https://league.example', SECRET = 'made+up/value==', ME = '0003';
/** say(path, q) → [status, body]. Everything else here answers 404, as a league server without these answers does. */
function open(say, { signIn = SECRET } = {}) {
  const kept = new Map(), on = {}, clock = { t: 0 }, now = () => Date.now() + clock.t, log = []; let at = new URL(`https://site.example/${signIn ? `#MFL_USER_ID=${encodeURIComponent(signIn)}` : ''}`);
  const env = { location: { get href() { return at.href; } }, history: { replaceState: (a, b, to) => { at = new URL(to, at); } }, crypto: globalThis.crypto, localStorage: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) }, addEventListener: (k, f) => { on[k] = f; } };
  const mfl = { players: { players: { player: [{ id: '900', name: 'Last, First', position: 'RB', team: 'KCC' }] } }, freeAgents: { freeAgents: { leagueUnit: { player: [{ id: '900' }] } } } };
  const connect = async (address, o = {}) => {
    const u = new URL(address), q = u.searchParams, type = q.get('TYPE'); log.push({ method: o.method || 'GET', path: u.pathname, q });
    const [status, said] = type ? [200, mfl[type]] : u.pathname === '/api/me' ? [200, { configured: true, franchise_id: ME, franchise_name: 'Made Up' }] : say(u.pathname, q);
    if (status === 0) throw new Error('no answer');
    return { ok: status === 200, status, headers: { get: () => null }, text: async () => (typeof said === 'string' ? said : JSON.stringify(said)) };
  };
  const session = openSession({ env, config: { workerBase: SERVER, leagueId: '74598', season: '2026' }, connect, now });
  return { session, clock, log, reads: createReads({ phone: session.phone, now }), go: (to) => { at = new URL(to, at); on.hashchange?.(); }, asked: () => log.filter((x) => x.path.startsWith('/api/read/')) };
}
const said = (name) => [ANSWERED[name].status, body(name)];
// every read: its address, the captured answer that fills it, and what it is asked about
const EACH = { cutPrices: ['cut-prices', 'cut_prices'], extensionTerms: ['extension', 'extension', { playerId: '15000' }], midYear: ['mid-year', 'mid_year_player', { playerId: '16000' }], restructures: ['restructures', 'restructures_open'], addsNow: ['waivers', 'waivers_bidding'], myOffers: ['trade-offers', 'trade_offers'], nextSeason: ['next-season-adjustments', 'next_season'], deadlines: ['windows', 'windows'] };

test('every address has one read, and each fills in from a real answer', async () => {
  assert.deepEqual(Object.values(ANSWERS).sort(), [...DESK].sort()); assert.deepEqual(Object.values(EACH).map(([p]) => `/api/read/${p}`).sort(), [...DESK].sort());
  for (const [name, [path, shape, args]] of Object.entries(EACH)) {
    assert.ok(READS.includes(name)); const o = open((p) => (p === `/api/read/${path}` ? said(shape) : NOT_THERE)), r = await o.reads.load(name, args); assert.equal(r.state, 'ready', `${name}: ${r.why}`); assert.ok(r.data);
    const [one] = o.asked(); assert.equal(o.asked().length, 1); assert.equal(one.method, 'GET'); assert.deepEqual([...one.q.keys()].sort(), ['L', 'MFL_USER_ID', 'YEAR', ...(args ? ['player_id'] : [])], name); assert.ok(!JSON.stringify(r).includes('made+up'));
  }
});
test('signed out, refused, not there yet, down, no answer and unreadable: one honest state each, and never an empty answer', async () => {
  for (const [name, [path, shape, args]] of Object.entries(EACH)) {
    const nobody = open(() => said(shape), { signIn: '' }); assert.equal((await nobody.reads.load(name, args)).state, 'signed_out', name); assert.equal(nobody.log.length, 0);
    const good = body(shape), cases = [['signed_out', ANSWERED.signed_out.status, ANSWERED.signed_out.body], ['unavailable', 403, ANSWERED.extension_not_mine.body], ['unavailable', ...NOT_THERE], ['failed', 503, ANSWERED.cut_prices_down.body], ['failed', 0], ['failed', 200, '<html>'], ['failed', 200, {}], ['failed', 200, []], ['failed', 200, 'null'],
      ['failed', 200, { ...good, status: 'unavailable' }], ['failed', 200, { ...good, ok: false }], ['failed', 200, { ...good, season: '2025' }], ['failed', 200, { ...good, league_id: '1' }], ['failed', 200, { ...good, franchise_id: '' }], ['failed', 200, { ok: true, status: 'ok', season: '2026', league_id: '74598', franchise_id: ME }]];
    for (const [want, ...answer] of cases) { const r = await open(() => answer).reads.load(name, args); assert.equal(r.state, want, `${name} ${path}: ${JSON.stringify(answer).slice(0, 90)}`); assert.equal(r.data, null); assert.ok(r.why); }
  }
});
test('not there yet: remembered, so pages don’t keep asking; a retry asks, and the answer fills in without a new page', async () => {
  let there = false; const o = open(() => (there ? said('cut_prices') : NOT_THERE)); for (let i = 0; i < 4; i++) assert.equal((await o.reads.load('cutPrices')).state, 'unavailable'); assert.equal(o.asked().length, 1);
  there = true; assert.equal((await o.reads.load('cutPrices')).state, 'unavailable'); o.clock.t = 11 * 60 * 1000; assert.equal((await o.reads.load('cutPrices')).state, 'ready');
  const again = open(() => (there ? said('cut_prices') : NOT_THERE)); there = false; await again.reads.load('cutPrices'); there = true; assert.equal((await again.reads.load('cutPrices', {}, { force: true })).state, 'ready');
});
test('a part the league couldn’t work out is unknown, never 0, never "none left"', async () => {
  const read = async (name, answer, args) => (await open(() => answer).reads.load(name, args)).data;
  const cut = await read('cutPrices', said('cut_prices')); assert.equal(cut.players[16650].price, null); assert.deepEqual(cut.players[16000], { price: 0, exempt: true }); assert.equal(cut.chargedTo, 2027);
  assert.equal((await read('cutPrices', [200, body('cut_prices', { charged_to: { status: 'unavailable', season: null } })])).chargedTo, null);
  assert.equal((await read('restructures', said('restructures_count_down'))).limit, null); assert.equal((await read('restructures', said('restructures'))).limit, null, 'after the deadline there is no count'); assert.deepEqual((await read('restructures', said('restructures_open'))).limit.max, 3);
  const mid = await read('midYear', said('mid_year_player_down'), { playerId: '16000' }); assert.equal(mid.player, null); assert.equal(mid.limit.max, 4); assert.equal((await read('midYear', [200, body('mid_year', { season_limit: { status: 'unavailable' } })])).limit, null);
  const dates = await read('deadlines', said('windows')); assert.equal(dates.option, null); assert.equal(dates.optionNote, 'First used in 2027, by the 2025 class.'); assert.deepEqual([dates.tag.day, dates.tag.passed], ['2026-05-21', true]);
  const next = await read('nextSeason', said('next_season')); assert.deepEqual([next.season, next.teams[0].total, next.teams[0].complete, next.teams[0].unpriced], [2027, 10000, false, ['P204']]); assert.deepEqual(next.teams[0].rows.map((r) => [r.kind, r.amount, r.playerName, r.nth]), [['Cut Penalty', 7000, 'P201', null], ['FA Auction Fine', 3000, null, 1]]);
  // a charge the league lists but doesn't count: its amount and reason stay with it, and only one with no amount is "not priced"
  const held = (await read('nextSeason', said('next_season_held'))).teams[0]; assert.deepEqual([held.total, held.complete, held.waiting, held.unpriced], [7000, false, 2, ['P204']]); assert.deepEqual(held.held.map((x) => [x.label, x.amount, x.why]), [['P205', 2000, 'Waiting for a decision']]);
  // counted, but not settled: the line says so and the total is never called final
  for (const [name, total, open] of [['next_season_decision_pending', 9000, 'Waiting for a decision'], ['next_season_fines_off', 10000, 'Fines are switched off']]) { const t = (await read('nextSeason', said(name))).teams[0]; assert.deepEqual([t.total, t.complete, t.rows.map((x) => x.open)], [total, false, ['', open]], name); }
  // a time of day is given only when the league has set one
  assert.equal((await read('deadlines', said('windows_exact'))).extension.timed, true); assert.deepEqual([dates.rookieLastYear.day, dates.rookieLastYear.passed], ['2027-05-27', false]);
  const unset = body('windows'); unset.windows.extension_final_year = structuredClone(ANSWERED.windows_not_set.body.windows.extension_final_year); assert.equal((await read('deadlines', [200, unset])).extension.timed, false);
  const split = body('windows', { notes: { tag: 'The dates don\'t agree.' } }); split.windows.tag = null; const noDate = await read('deadlines', [200, split]); assert.equal(noDate.tag, null); assert.equal(noDate.notes.tag, 'The dates don’t agree.');
  // a length his team has no spot for is not among the terms, and the reason comes with it
  const full = await read('extensionTerms', said('extension_two_years_full'), { playerId: '15000' }); assert.deepEqual([full.eligible, Object.keys(full.terms), Object.keys(full.full)], [true, ['ext1'], ['ext2', 'ext2-loaded']]); assert.match(full.full.ext2, /already has 6 three-year contracts/);
  // a price that isn't a number, a total that doesn't add up, or a player who isn't the one asked about: none of it is used
  const bad = structuredClone(body('cut_prices')); bad.players[15000].cut_price = '6176'; for (const [name, answer, args] of [['cutPrices', [200, bad]], ['nextSeason', [200, body('next_season', { total: 1 })]], ['extensionTerms', said('extension'), { playerId: '1' }]]) assert.equal((await open(() => answer).reads.load(name, args)).state, 'failed', name);
});
test('each player is his own read, and all of it goes the moment the sign-in changes', async () => {
  const o = open((p, q) => (p.endsWith('extension') ? [200, body('extension', { player_id: q.get('player_id') })] : said('cut_prices'))); await o.session.check(); await o.reads.load('cutPrices');
  for (const playerId of ['1', '2']) assert.equal((await o.reads.load('extensionTerms', { playerId })).data.playerId, playerId); assert.equal(o.reads.snapshot('extensionTerms', { playerId: '3' }).state, 'loading');
  o.reads.invalidate(); assert.equal(o.reads.snapshot('extensionTerms', { playerId: '1' }).state, 'stale', 'a send makes each of them old'); assert.equal((await o.reads.load('extensionTerms')).state, 'failed', 'no player, no question');
  o.go('#MFL_USER_ID=someone-else'); for (const [name, args] of [['cutPrices'], ['extensionTerms', { playerId: '1' }], ['extensionTerms', { playerId: '2' }]]) assert.equal(o.reads.snapshot(name, args).data, null);
});

// ---------------- what the pages show ----------------
test('a cut price: the league’s replaces this site’s, a difference is said, and an unsettled one is not known', () => {
  const own = { cost: 1500, why: 'Worked out here.' };
  assert.equal(leagueCut(own, undefined), own); assert.deepEqual(leagueCut(own, { price: 1500 }), { ...own, own: 1500 });
  const other = leagueCut(own, { price: 6176 }); assert.equal(other.cost, 6176); assert.match(other.why, /league’s price\. This site had worked out \$1,500\./);
  const none = leagueCut(own, { price: null }); assert.equal(none.cost, null); assert.match(none.why, /hasn’t confirmed this price yet/); assert.equal(leagueCut({ cost: null, why: '' }, { price: 0 }).cost, 0);
});
test('an answer is used for its own team only, and never without a live session', () => {
  const d = { franchiseId: ME, season: 2027, teams: [{ id: ME, total: 0 }] }; setLeagueAnswers(() => d);
  try { assert.equal(leagueAnswer(ME, 'nextSeason'), d); assert.equal(leagueAnswer('0004', 'nextSeason'), null); assert.equal(chargesFor(ME, 2027).total, 0); assert.equal(chargesFor(ME, 2028), null); } finally { setLeagueAnswers(null); }
  assert.equal(leagueAnswer(ME, 'nextSeason'), null);
});

const deal = (id, over = {}) => ({ playerId: id, franchiseId: ME, rosterStatus: 'ROSTER', currentSalary: 30000, remainingYears: 1, salarySchedule: [30000], contractStatus: 'Vet-FAA', term: 2, tcv: 60000, aavSegments: [30000], ...over });
const sample = () => { const rows = [deal('15000'), deal('16181', { currentSalary: 20000, remainingYears: 3, salarySchedule: [20000, 20000, 20000] }), deal('16650')]; return { season: 2026, snapshotDate: '2026-08-20', contracts: { rows, unread: [], summaries: [{ franchiseId: ME, capSetting: 300000, reportedSalary: 80000 }] },
  rosters: { rows: rows.map((r) => ({ playerId: r.playerId, franchiseId: ME, rosterStatus: 'ROSTER', name: `Player ${r.playerId}`, position: 'RB' })) }, adjustments: { teams: [{ franchiseId: ME, total: 0 }] }, calendar: { rows: [{ season: 2026, key: 'contractDeadline', start: '2026-09-06' }] }, transactions: { rows: [], players: [] }, draft: { inventory: [], picks: [] } }; };
test('Front Office: with no answers every figure is this site’s own; once they are read, an open page only has to draw again', async () => {
  const team = officeTeam(sample(), ME), row = team.rows.find((r) => r.id === '15000'), other = team.rows.find((r) => r.id === '16181'), ownCut = row.cut, ownPrice = extensionPrice(row, 1, 2026), ownActions = JSON.stringify(row.actions);
  assert.equal(row.actions, row.actions, 'worked out once'); assert.ok(!ownPrice.league);
  const o = open((p, q) => (p.endsWith('/extension') ? (q.get('player_id') === '15000' ? said('extension') : said('extension_no')) : p.endsWith('/cut-prices') ? said('cut_prices') : NOT_THERE)); await o.session.check(); await o.reads.load('cutPrices');
  setLeagueAnswers((name, args) => o.reads.snapshot(name, args).data);
  try {
    assert.equal(row.cut.cost, 6176); if (ownCut.cost !== 6176 && ownCut.cost !== null) assert.match(row.cut.why, /This site had worked out/); assert.equal(row.chargeSeason, 2027);
    assert.equal(team.rows.find((r) => r.id === '16650').cut.cost, null, 'the league hasn’t priced him');
    await o.reads.load('extensionTerms', { playerId: '15000' }); const p = extensionPrice(row, 1, 2026), two = extensionPrice(row, 2, 2026); assert.deepEqual([p.league, p.next, p.tcv, p.guaranteed, two.next, two.tcv], [true, 40000, 70000, 52500, 50000, 130000]);
    assert.equal(p.own, ownPrice.ok ? ownPrice.next : null); assert.ok(!extensionPrice(row, 1, 2027).league, 'the league prices only its own season'); assert.ok(!extensionPrice(other, 1, 2026).league);
    setLeagueAnswers((name) => (name === 'extensionTerms' ? { franchiseId: ME, season: 2026, terms: {}, full: { ext2: 'No spot.' } } : null)); const none = extensionPrice(row, 2, 2026); assert.deepEqual([none.full, none.league], ['No spot.', undefined]); assert.equal(none.next, 50000, 'this site’s own price stays for planning');
    setLeagueAnswers((name, args) => o.reads.snapshot(name, args).data); o.session.signOut(); assert.deepEqual(row.cut, ownCut, 'signed out: this site’s own again'); assert.equal(JSON.stringify(row.actions), ownActions);
  } finally { setLeagueAnswers(null); }
});
