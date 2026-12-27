// The league's own answers about the signed-in owner's team (src/live/answers.js): each read in every state, what the pages do with them, and the reviews
// built on them. The answers are ones the server module really gave to made-up teams (tests/lib/desktop_answers.json). No request leaves this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openSession } from '../src/live/session.js';
import { pageDoor, askLeague } from './lib/sign_in_world.mjs';
import { createReads, READS } from '../src/live/reads.js';
import { ANSWERS, readCallups } from '../src/live/answers.js';
import { ANSWERED, body, DESK, NOT_THERE } from './lib/desktop_answers.mjs';
import { setLeagueAnswers, leagueAnswer, leagueCut } from '../src/data/league_answers.js';
import { officeTeam, extensionPrice } from '../src/data/cap_team.js';
import { rulingWords } from '../src/components/front_office/rulings.js';
import { earlierCallups } from '../src/data/taxi_rule.js';
import { chargesFor } from '../src/components/front_office/league_facts.js';

const SERVER = 'https://league.example', SECRET = 'made+up/value==', ME = '0003';
/** say(path, q) → [status, body]. Everything else here answers 404, as a league server without these answers does. */
function open(say, { signIn = SECRET } = {}) {
  const kept = new Map(), on = {}, clock = { t: 0 }, now = () => Date.now() + clock.t, log = []; const at = new URL('https://site.example/');
  const env = { location: { get href() { return at.href; } }, history: { replaceState() {} }, crypto: globalThis.crypto, localStorage: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) }, addEventListener: (k, f) => { on[k] = f; } };
  const mfl = { players: { players: { player: [{ id: '900', name: 'Last, First', position: 'RB', team: 'KCC' }] } }, freeAgents: { freeAgents: { leagueUnit: { player: [{ id: '900' }] } } } };
  const connect = async (address, o = {}) => {
    const u = new URL(address), q = u.searchParams, type = q.get('TYPE'); log.push({ method: o.method || 'GET', path: u.pathname, q });
    const [status, said] = type ? [200, mfl[type]] : u.pathname === '/api/me' ? [200, { configured: true, franchise_id: ME, franchise_name: 'Made Up' }] : say(u.pathname, q);
    if (status === 0) throw new Error('no answer');
    return { ok: status === 200, status, headers: { get: () => null }, text: async () => (typeof said === 'string' ? said : JSON.stringify(said)) };
  };
  const D = pageDoor(askLeague(connect, SERVER), signIn); env.channel = D.channel;
  const session = openSession({ env, config: { workerBase: SERVER, leagueId: '74598', season: '2026' }, connect, door: D.door, now });
  return { session, clock, log, reads: createReads({ phone: session.phone, now }), other: D.other, asked: () => log.filter((x) => x.path.startsWith('/api/read/')) };
}
const said = (name) => [ANSWERED[name].status, body(name)];
// every read: its address, the captured answer that fills it, and what it is asked about
const EACH = { cutPrices: ['cut-prices', 'cut_prices'], extensionTerms: ['extension', 'extension', { playerId: '15000' }], midYear: ['mid-year', 'mid_year_player', { playerId: '16000' }], restructures: ['restructures', 'restructures_open'], addsNow: ['waivers', 'waivers_bidding'], myOffers: ['trade-offers', 'trade_offers'], nextSeason: ['next-season-adjustments', 'next_season'], deadlines: ['windows', 'windows'],
  contractLog: ['contract-log', 'contract_log'], threeTeam: ['three-team', 'three_team'], lineupRulings: ['lineup-rulings', 'lineup_rulings'], taxiCallups: ['taxi-callups', 'taxi_callups'] };

test('every address has one read, and each fills in from a real answer', async () => {
  assert.deepEqual(Object.values(ANSWERS).sort(), [...DESK].sort()); assert.deepEqual([...Object.values(EACH).map(([p]) => `/api/read/${p}`), '/api/read/past-contracts'].sort(), [...DESK].sort());   // the last one has a test of its own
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
  o.other('someone-else'); for (const [name, args] of [['cutPrices'], ['extensionTerms', { playerId: '1' }], ['extensionTerms', { playerId: '2' }]]) assert.equal(o.reads.snapshot(name, args).data, null);
});

test('contract log: the league’s rows with their yearly amounts; a kind this page doesn’t know, or amounts that aren’t there, is no answer', async () => {
  const read = async (b) => open(() => [200, b]).reads.load('contractLog'), good = body('contract_log'), r = await read(good); assert.equal(r.data.season, 2026); assert.equal(r.data.rows.length, good.submissions.length); assert.ok(Number.isFinite(r.data.readAt));
  assert.deepEqual([...new Set(r.data.rows.map((x) => x.kind))].sort(), ['extension', 'myac', 'mym', 'restructure', 'tag']); assert.equal(r.data.rows.filter((x) => x.void).length, 1); assert.deepEqual(r.data.rows.find((x) => x.kind === 'mym').now, { type: 'Vet-Ext1', years: [5000, 5000] });
  // the server says how each was sent in as one of eight words: the page shows none of them, and refuses the one that undoes an earlier entry
  for (const source of ['website', 'mobile', 'trade', 'discord', 'league', 'record', 'other']) { const b = body('contract_log'); b.submissions[0].source = source; assert.deepEqual((await read(b)).data.rows, r.data.rows, source); }
  for (const change of [(x) => { x.source = 'reverted'; }, (x) => { x.kind = 'untag'; }, (x) => { x.new.contract_info = ''; x.new.salary = null; }, (x) => { x.submitted_at_utc = null; }, (x) => { x.franchise_id = '0099'; }]) { const b = body('contract_log'); change(b.submissions[1]); assert.equal((await read(b)).state, 'failed'); }
  assert.equal((await open(() => [503, ANSWERED.contract_log_down.body]).reads.load('contractLog')).state, 'failed');
});
test('three-team trades and lineup rulings: only what was sent, and "none" only when the league said none', async () => {
  const three = (await open(() => said('three_team')).reads.load('threeTeam')).data; assert.equal(three.trades.length, 3); assert.equal(three.unread, 0); assert.deepEqual([three.trades[0].state, three.trades[0].startedBy, three.trades[0].over], ['done', ME, true]);
  const read = async (b) => open(() => [200, b]).reads.load('lineupRulings'), r = (await read(body('lineup_rulings'))).data; assert.deepEqual(r.rulings[0], { week: 2, upheld: true, offense: 1, applied: false, day: '2026-10-02T13:00:00Z' }); assert.deepEqual(r.picks[0], { week: 2, year: 2027, round: 2, from: ME, state: 'reserved' });
  assert.deepEqual((({ rulings, picks }) => [rulings, picks])((await read(body('lineup_rulings_none'))).data), [[], []]);
  for (const change of [{ shows: 'all' }, { rulings: undefined }, { held_picks: null }, { rulings: [{ week: 3, ruling: 'maybe' }] }, { rulings: [{ ...body('lineup_rulings').rulings[0], notice_posted_at_utc: '' }] }]) assert.equal((await read(body('lineup_rulings', change))).state, 'failed', JSON.stringify(change));
});
test('lineup rulings in words: which offense, whether the penalty is applied, and what happens to each held pick', async () => {
  const d = (await open(() => said('lineup_rulings')).reads.load('lineupRulings')).data, w = rulingWords(d, ME, (id) => `Team ${id}`); assert.equal(w.none, false); assert.deepEqual(w.rulings[1], { day: '2026-10-03', text: 'Week 3: lineup violation, the first this season. The penalty hasn’t been marked as applied yet.' });
  assert.equal(w.picks[1], 'This team’s 2027 Round 3 pick, for Week 3. Held for the penalty, so it can’t be traded.');
  const other = rulingWords({ rulings: [{ week: 4, upheld: false, offense: null, applied: false, day: 'x' }], picks: ['obligation', 'needs_selection', 'traded_away', 'secured', 'released'].map((state) => ({ week: 4, year: 2028, round: 1, from: '0004', state })) }, ME, (id) => `Team ${id}`);
  assert.deepEqual(other.rulings, [{ day: null, text: 'Week 4: excused. No penalty.' }]); assert.ok(other.picks.every((x) => /^Team 0004’s 2028 Round 1 pick, for Week 4\. [A-Z]/.test(x)) && new Set(other.picks).size === 5);
});
test('contracts from earlier seasons: the league’s small answer when there is one, and the older one until then', async () => {
  const bundle = { player_id: '13001', contract_history: [{ season: 2025, franchise_id: '0001', salary: 7000, contract_year: 1, contract_status: 'Rookie' }] }, args = { playerId: '13001' }, league = (small) => (p) => (p === '/api/read/past-contracts' ? small : p === '/api/player-bundle' ? [200, bundle] : NOT_THERE);
  const now = open(league(said('past_contracts'))), r = await now.reads.load('pastContracts', args); assert.equal(r.state, 'ready'); assert.deepEqual(r.data.seasons.map((x) => x.season), [2025, 2024, 2023, 2022]); assert.ok(!now.log.some((x) => x.path === '/api/player-bundle')); assert.deepEqual([...now.asked()[0].q.keys()].sort(), ['L', 'MFL_USER_ID', 'YEAR', 'player_id']);
  for (const small of [NOT_THERE, [503, { ok: false, status: 'unavailable' }], [200, body('past_contracts', { player_id: '1' })], [200, body('past_contracts', { contract_history: null })]]) { const o = open(league(small)), x = await o.reads.load('pastContracts', args); assert.equal(x.state, 'ready'); assert.deepEqual(x.data.seasons.map((s) => s.salary), [7000]); }
  const nobody = open(league(said('past_contracts')), { signIn: '' }); assert.equal((await nobody.reads.load('pastContracts', args)).state, 'ready', 'public, as it was'); assert.equal(nobody.asked().length, 0);
  assert.equal((await open((p) => (p === '/api/read/past-contracts' ? [503, {}] : [500, {}])).reads.load('pastContracts', args)).state, 'failed');
});
test('call-ups: a finished season’s weeks only once they are final, with a player the league couldn’t count left unknown', async () => {
  const read = async (b) => (await open(() => [200, b]).reads.load('taxiCallups')), this_ = (await read(body('taxi_callups'))).data; assert.deepEqual(this_.history, {}, 'this season isn’t over');
  // a season on: the same answer, asked by a site built for 2027
  const next = body('taxi_callups_next'), d = readCallups(next); assert.deepEqual(Object.keys(d.history), ['2026']); assert.deepEqual([d.history[2026][26112], d.history[2026][26114]], [[], [3, 5]]);
  const odd = structuredClone(next); odd.players[26112][2026] = null; assert.equal(readCallups(odd).history[2026][26112], null); const open_ = structuredClone(next); open_.seasons[0].final = false; assert.deepEqual(readCallups(open_).history, {});
  // a season missing for a player is a season not on record: the rule reads it as unknown, never as none
  const gap = structuredClone(next); delete gap.players[26112][2026]; assert.equal(earlierCallups(readCallups(gap).history, '26112', { season: 2027, year: 2026 }), null); assert.equal(earlierCallups(d.history, '26112', { season: 2027, year: 2026 }), 0);
  for (const change of [(b) => { b.players[26113][2026] = [3, 'x']; }, (b) => { b.players = {}; }, (b) => { b.seasons = []; }, (b) => { b.players[26113][2026] = [19]; }]) { const b = structuredClone(next); change(b); assert.throws(() => readCallups(b)); }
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
    setLeagueAnswers((name, args) => o.reads.snapshot(name, args).data); await o.session.signOut(); assert.deepEqual(row.cut, ownCut, 'signed out: this site’s own again'); assert.equal(JSON.stringify(row.actions), ownActions);
  } finally { setLeagueAnswers(null); }
});
