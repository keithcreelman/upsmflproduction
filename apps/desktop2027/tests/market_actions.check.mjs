// The trade block and three-team trades as the league answers them, and what each review says. The answers come from a made-up league; the trade block's shape is
// the one MFL and the league server really gave on December 24, 2026. The send switch is off here, as it is on the site, so nothing can leave.
import test from 'node:test';
import assert from 'node:assert/strict';
import { simLeague, ME, OTHER, SIGN_IN, NOW } from './browser/sim_league.mjs';
import { openSession } from '../src/live/session.js';
import { pageDoor, askLeague } from './lib/sign_in_world.mjs';
import { createReads } from '../src/live/reads.js';
import { createActions } from '../src/live/actions.js';
import { blockFrom, threeFrom } from '../src/live/market_reads.js';
import { blockKey, LOOKING_FOR_MOST } from '../src/live/market_actions.js';
import { extensionOf } from '../src/data/trade_core.js';
import { officeTeam } from '../src/data/cap_team.js';
import { calledOff } from '../src/components/market/trade_offers.js';
import { ANSWERED } from './lib/desktop_answers.mjs';
/** The shared phone code reads the clock itself, and the made-up league's next waiver run is a fixed day. For one test only: the offline tests share a process. */
const onItsDay = (t) => t.mock.method(Date, 'now', () => NOW);
const body = (name) => structuredClone(ANSWERED[name].body);

const THIRD = '0005', DAY = 86400, at = (days) => Math.floor(NOW / 1000 - days * DAY);
async function open(change = () => {}, { signedIn = true, countsApart } = {}) {
  const L = simLeague(); L.market = true; change(L);
  const kept = new Map(); const here = new URL('https://site.example/');
  const env = { location: { get href() { return here.href; } }, history: { replaceState() {} }, crypto: globalThis.crypto, localStorage: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) }, addEventListener() {} };
  const connect = async (url, o = {}) => { const out = await L.answer(o.method || 'GET', new URL(url), o.body ? JSON.parse(o.body) : null); if (!out) throw new TypeError('Failed to fetch'); return { ok: out[0] < 300, status: out[0], headers: { get: (k) => out[2]?.[k] ?? null }, text: async () => JSON.stringify(out[1]) }; };
  const now = () => NOW, session = openSession({ env, config: { workerBase: 'https://league.example', leagueId: '74598', season: '2026' }, connect, door: pageDoor(askLeague(connect), signedIn ? SIGN_IN : '').door, now }), reads = createReads({ phone: session.phone, now });
  const actions = createActions({ phone: session.phone, session, reads, now, setTimeout: (f) => setTimeout(f, 0), league: () => L.snapshot, extensionOf, countsApart }); await session.check();
  return { L, session, reads, actions };
}
const one = (L, team, n = 0) => L.teams[team].filter((p) => p.status === 'ROSTER')[n].id;
const posts = (L) => L.posts.filter((p) => p.path !== '/api/trades/compliance-preview');

test('trade block: only teams that posted, a lone answer, picks, stale notes left out, and what can’t be read is counted', () => {
  const row = (franchise_id, willGiveUp, inExchangeFor = '', timestamp = '1795641724') => ({ franchise_id, willGiveUp, inExchangeFor, timestamp });
  const said = { ok: true, notes: [{ franchise_id: '0001', player_id: '17120', note: 'Loves <b>zone</b>' }, { franchise_id: '0001', player_id: '13593', note: 'left long ago' }] };
  const b = blockFrom({ tradeBaits: { tradeBait: [row('0001', '17120,FP_0004_2027_2,DP_0_3,XX_1', ' Need a kicker '), row('0003', '', 'Looking for picks'), row('0004', '', '')] } }, said, 2026);
  assert.deepEqual(b.teams, [{ team: '0001', players: ['17120'], picks: ['f2027-2-0004', 'd2026-1-04'], unread: 1, lookingFor: 'Need a kicker', at: 1795641724000, notes: { 17120: 'Loves <b>zone</b>' } }, { team: '0003', players: [], picks: [], unread: 0, lookingFor: 'Looking for picks', at: 1795641724000, notes: {} }]);
  assert.equal(b.notesRead, true); assert.deepEqual(blockFrom({ tradeBaits: { tradeBait: row('0002', '5') } }, null, 2026), { teams: [{ team: '0002', players: ['5'], picks: [], unread: 0, lookingFor: '', at: 1795641724000, notes: {} }], notesRead: false });
  assert.deepEqual(blockFrom({ tradeBaits: {} }, null, 2026).teams, [], 'nobody posted'); for (const bad of [null, {}, { error: 'x' }]) assert.equal(blockFrom(bad, null, 2026), null, 'an answer that isn’t a block is not an empty block');
});
test('trade block: read without a sign-in; when this site’s door doesn’t pass it, that is said and nothing is shown as empty', async () => {
  const { reads } = await open((L) => { L.block = [{ franchise_id: OTHER, willGiveUp: one(L, OTHER), inExchangeFor: 'A safety', timestamp: String(at(3)) }]; }, { signedIn: false });
  const r = await reads.load('tradeBlock'); assert.equal(r.state, 'ready', r.why); assert.equal(r.data.teams[0].lookingFor, 'A safety');
  const today = await open((L) => { L.market = false; }); for (const n of ['tradeBlock', 'threeTeam']) { const x = await today.reads.load(n); assert.deepEqual([x.state, x.data], ['unavailable', null], n); }
  assert.match((await today.actions.prepare('trade_block', { players: [], base: blockKey({}) })).why, /can’t be done here yet: MFL’s trade block/);
});
test('trade block: the review names what goes on and off, says it is public, and refuses a list that changed or a player who left', async () => {
  const start = (L) => { L.block = [{ franchise_id: ME, willGiveUp: `503,504`, inExchangeFor: 'Picks', timestamp: String(at(3)) }]; L.blockNotes = [{ franchise_id: ME, player_id: '503', note: 'Fast' }]; };
  const { L, reads, actions } = await open(start), mine = (await reads.load('tradeBlock')).data.teams[0], base = blockKey(mine), args = { players: ['504', '505'], picks: [], lookingFor: 'A safety', notes: { 503: 'Fast', 505: 'New note' }, base };
  const p = await actions.prepare('trade_block', args); assert.equal(p.ok, true, p.why); const text = p.lines.join('\n');
  assert.match(text, /Going on: Sample Extra 505/); assert.match(text, /Coming off: Sample Extra 503/); assert.match(text, /Looking for: A safety/); assert.match(text, /2 players on your block/); assert.match(text, /every owner can see it\. Discord posts are off, so none goes out/); assert.doesNotMatch(text, /504/);
  assert.equal((await actions.send(p)).outcome, 'sending_off'); assert.deepEqual(posts(L), []);
  assert.match((await actions.prepare('trade_block', { ...args, base: blockKey({ players: ['503'] }) })).why, /changed on MFL since you started/); assert.match((await actions.prepare('trade_block', { ...args, base: null })).why, /changed on MFL/);
  assert.match((await actions.prepare('trade_block', { players: mine.players, lookingFor: 'Picks', notes: mine.notes, base })).why, /Nothing has changed/); assert.match((await actions.prepare('trade_block', { ...args, players: [one(L, OTHER)] })).why, /isn’t on your roster/);
  assert.match((await actions.prepare('trade_block', { ...args, lookingFor: 'x'.repeat(LOOKING_FOR_MOST + 1) })).why, /256 characters at most\. That is 257/);
  const odd = await open((X) => { start(X); X.block[0].willGiveUp += ',ZZ_9'; }), k = blockKey((await odd.reads.load('tradeBlock')).data.teams[0]); assert.match((await odd.actions.prepare('trade_block', { ...args, base: k })).why, /saving would remove it/);
});
test('three teams: the review says who sends what to whom, each leg’s salary limit holds, and all three must take part', async () => {
  const { L, actions } = await open(), b = one(L, OTHER), c = one(L, THIRD), legs = [{ from: ME, to: OTHER, tokens: ['P_503'], cap: 2 }, { from: OTHER, to: THIRD, tokens: [`P_${b}`], cap: 0 }, { from: THIRD, to: ME, tokens: [`P_${c}`], cap: 0 }], args = { teams: [OTHER, THIRD], legs, note: 'Hello' };
  const p = await actions.prepare('three_team_trade', args); assert.equal(p.ok, true, p.why); assert.equal(p.lines.length, 5);
  assert.match(p.lines[0], /^You send Team 0002: .*503.*\$2,000 of cap$/); assert.match(p.lines[1], /^Team 0002 sends Team 0005: /); assert.match(p.lines[2], /^Team 0005 sends you: /); assert.match(p.lines[3], /Both other teams have to accept.*once all three have accepted, nobody can/); assert.equal((await actions.send(p)).outcome, 'sending_off'); assert.deepEqual(posts(L), []);
  // his salary is $5,000, so the most is $2,000
  assert.match((await actions.prepare('three_team_trade', { ...args, legs: [{ ...legs[0], cap: 3 }, legs[1], legs[2]] })).why, /half the salary/); assert.match((await actions.prepare('three_team_trade', { ...args, legs: legs.slice(0, 2) })).why, /Every team has to send/);
  for (const teams of [[OTHER], [OTHER, OTHER], [OTHER, ME], ['0099', OTHER]]) assert.match((await actions.prepare('three_team_trade', { ...args, teams })).why, /two other teams/);
  assert.match((await actions.prepare('three_team_trade', { ...args, legs: [{ ...legs[0], tokens: ['P_503', 'P_999999'], cap: 0 }, legs[1], legs[2]] })).why, /isn’t available from that team/);
});
test('three teams: read in the league’s own shape; only the team that started one can call it off, and only while it waits', async () => {
  const row = (id, more) => ({ id, league_id: '74598', season: '2026', initiator_fid: ME, team_b_fid: OTHER, team_b_state: 'accepted', team_c_fid: THIRD, team_c_state: 'pending', status: 'collecting', notes: 'words', created_at_utc: '2026-12-22T10:00:00Z', updated_at_utc: '2026-12-22T10:00:00Z', extension_requests_json: '[]',
    legs_json: JSON.stringify([{ from: ME, to: OTHER, asset_tokens: ['P_503', 'FP_0008_2027_2'], cap_k: 2 }, { from: OTHER, to: THIRD, asset_tokens: ['DP_2026_1_4'], cap_k: 0 }]), ...more });
  const { reads, actions } = await open((L) => { L.three = [row('a'), row('b', { initiator_fid: OTHER, team_b_fid: ME }), row('c', { status: 'cancelled', failure_reason: `declined_by_${THIRD}`, team_c_state: 'declined' }), row('d', { status: 'cancelled', failure_reason: 'cancelled_by_commissioner', cancel_reason: 'Said why' })]; });
  const r = await reads.load('threeTeam'); assert.equal(r.state, 'ready', r.why); const [a, b, c, d] = r.data.trades;
  assert.deepEqual([a.state, a.startedBy, a.answers, a.waitingOn, a.canCancel, a.over], ['waiting', ME, { [ME]: 'started', [OTHER]: 'yes', [THIRD]: 'waiting' }, [THIRD], true, false]);
  assert.deepEqual(a.legs, [{ from: ME, to: OTHER, refs: ['p503', 'f2027-2-0008', 'm2000'], unread: 0 }, { from: OTHER, to: THIRD, refs: ['d2026-1-04'], unread: 0 }]); assert.deepEqual([b.canCancel, b.startedBy], [false, OTHER]);
  assert.deepEqual([c.state, c.over, c.offBy.rejected, c.offBy.team, c.canCancel], ['off', true, true, THIRD, false]); assert.doesNotMatch(JSON.stringify(r.data), /Team 000/, 'no names come along');
  // the commissioner's reason is the league's: if one were ever sent, no page keeps it. The trade's own note stays
  assert.deepEqual(d.offBy, { team: null, role: 'commissioner', rejected: false }); assert.equal(d.note, 'words'); const told = threeFrom({ ok: true, trades: [{ ...body('three_team').trades[0], status: 'cancelled', state_view: { code: 'cancelled' }, cancelled: { by_fid: '', by_role: 'commissioner', code: 'cancelled_by_commissioner', reason: 'Said why' } }] }, '0003', 2026); assert.equal(told.trades.length, 1); assert.doesNotMatch(JSON.stringify(told), /Said why/);
  assert.equal(calledOff(d, ME, (id) => `Team ${id}`), 'This trade was canceled.'); assert.equal(calledOff(c, ME, (id) => `Team ${id}`), `Team ${THIRD} rejected it.`);
  const p = await actions.prepare('three_team_cancel', { id: 'a' }); assert.equal(p.ok, true, p.why); assert.match(p.lines.join(), /All three teams are told/); assert.equal((await actions.send(p)).outcome, 'sending_off');
  for (const id of ['b', 'c']) assert.match((await actions.prepare('three_team_cancel', { id })).why, /Only the team that started/); assert.match((await actions.prepare('three_team_cancel', { id: 'zz' })).why, /no longer on your list/);
  assert.equal(threeFrom({ ok: true, three_way: [{ id: 'x', participants: [] }] }, ME, 2026).unread, 1, 'one that can’t be read is counted'); assert.equal(threeFrom({ ok: false }, ME, 2026), null);
});
test('an extension in a trade asks the league the same question as one made alone, and is refused when it would be refused alone', async () => {
  const { L, actions } = await open(), offer = (ext, give = ['P_503']) => ({ to: OTHER, give, get: [`P_${one(L, OTHER)}`], ext }), mine = (playerId, years = 1) => [{ playerId, from: ME, to: OTHER, years }];
  const alone = await actions.prepare('extension', { playerId: '503', years: 1 }); assert.equal(alone.ok, true, alone.why); L.asked.length = 0;
  const p = await actions.prepare('trade_offer', offer(mine('503'))); assert.equal(p.ok, true, p.why); assert.ok(L.asked.some((x) => x.startsWith('/api/read/extension') && /player_id=503/.test(x)), 'the league is asked');
  // $5,000 now and $15,000 next season, by the made-up league's own terms: the figures of the extension made alone
  assert.deepEqual(alone.terms.years.map((y) => y.amount), [5000, 15000]); assert.match(p.lines.find((l) => /extend/i.test(l)), /^You extend .*503 one year first: 2026 \$5,000, 2027 \$15,000\. Guaranteed \$15,000\.$/); assert.doesNotMatch(JSON.stringify(p), /CL 2|TCV/);
  L.down.add('/api/read/extension'); const [no, noAlone] = [await actions.prepare('trade_offer', offer(mine('503'))), await actions.prepare('extension', { playerId: '503', years: 1 })]; assert.equal(no.ok, false); assert.equal(no.why, noAlone.why, 'the same words');
  L.down.delete('/api/read/extension'); assert.match((await actions.prepare('trade_offer', offer(mine('503', 3)))).why, /one or two more years/);
  // another team's player: this site's own rule for that team decides, by the same function its Front Office uses
  const his = one(L, OTHER), row = officeTeam(L.snapshot, OTHER).rows.find((r) => r.id === his), can = row.actions.some((a) => a.key === 'extend' && a.state === 'now'), q = await actions.prepare('trade_offer', offer([{ playerId: his, from: OTHER, to: ME, years: 1 }])); assert.equal(q.ok, can, q.why); if (!can) assert.match(q.why, /can’t be extended/);
  // when nobody could check who is under a tag's limits, another team's extension waits, whatever this site's own rule says
  L.down.add('/api/tag-locks'); const blind = await open((X) => { X.down.add('/api/tag-locks'); }), z = await blind.actions.prepare('trade_offer', offer([{ playerId: his, from: OTHER, to: ME, years: 1 }])); assert.equal(z.ok, false); assert.match(z.why, /tag limits couldn’t be checked/);
});
test('trade block: a player’s note saved into MFL’s one text is shown once, as the note, and never as what the team is looking for', () => {
  const row = (willGiveUp, inExchangeFor) => ({ tradeBaits: { tradeBait: { franchise_id: '0001', willGiveUp, inExchangeFor, timestamp: '1795641724' } } }), notes = { ok: true, notes: [{ franchise_id: '0001', player_id: '5', note: 'hot now' }, { franchise_id: '0001', player_id: '6', note: 'old one' }, { franchise_id: '0002', player_id: '7', note: 'other team' }] };
  const said = (text, n = notes) => blockFrom(row('5', text), n, 2026).teams[0];
  assert.deepEqual([said('A safety · Green, Mike: hot now').lookingFor, said('A safety · Green, Mike: hot now').notes], ['A safety', { 5: 'hot now' }]); assert.equal(said('Rodgers, Aaron: old one').lookingFor, '', 'a note on someone who came off the list');
  assert.equal(said('A · B').lookingFor, 'A · B'); assert.equal(said('X: other team').lookingFor, 'X: other team'); assert.equal(said('A safety · Green, Mike: hot now', null).lookingFor, 'A safety · Green, Mike: hot now', 'without the notes it can’t be told apart, so MFL’s words stay');
});
test('a player whose call-ups two records count differently: no review gives his cut price, the league’s included, and everyone else is as before', async (t) => {
  onItsDay(t);
  const why = 'The league and MFL’s weekly pages count his 2026 call-ups differently.', apart = (priced) => ({ countsApart: () => (fid) => (fid === ME ? [{ id: '501', why, priced }] : []) }), start = (L) => { L.window = 'fcfs'; L.teams[ME].find((p) => p.id === '504').status = 'TAXI_SQUAD'; };
  const drop = (o, playerId) => o.actions.prepare('roster_move', { playerId, move: 'drop', estimate: null });
  const o = await open(start, apart(false)), p = await drop(o, '501'); assert.equal(p.ok, false); assert.match(p.why, /count his call-ups differently, and the price depends on it/); assert.doesNotMatch(JSON.stringify(p), /No cap charge|1,500/);
  assert.equal((await drop(o, '503')).ok, true); const add = await o.actions.prepare('add_player', { add: '9001', drop: '501' }); assert.equal(add.ok, false); assert.match(add.why, /can’t be dropped: .*differently/);
  // his price is the same whichever count is right, or nothing differs, or this build has no record to compare: as before
  for (const x of [apart(true), { countsApart: () => () => [] }, { countsApart: () => null }, {}]) { const r = await drop(await open(start, x), '501'); assert.equal(r.ok, true, r.why); assert.match(r.lines.join(), /cap charge/i); }
});
// league_context_v1.md §A4: groups that could together go past the cap are a warning, and MFL decides at the run. A bid that can't fit alone is refused.
test('bids: groups that could go over together are warned about and can be reviewed; one that can’t fit alone is refused; an empty group is a cancel', async (t) => {
  onItsDay(t);
  const bid = (add, amount, drop = '') => ({ add, amount, drop }), start = (picks) => (L) => { L.window = 'bbid'; L.bids = picks ? [{ round: 1, picks }] : []; }, held = [{ add_pid: '9001', bid_dollars: 100000, drop_pid: '502' }], group = (g, bids, first = held) => open(start(first)).then((o) => o.actions.prepare('waiver_bids', { group: g, bids }));
  const p = await group(2, [bid('9002', 100000, '503')]); assert.equal(p.ok, true, p.why); assert.equal(p.title, 'Bids for group 2'); assert.match(p.lines[0], /^1\. .*\$100,000, dropping /); assert.match(p.lines[1], /^Together your bids can come to \$[\d,]+ more than your cap room\. MFL decides at the run: a bid that doesn’t fit isn’t awarded\.$/); assert.equal(p.lines.length, 2);
  const alone = await group(2, [bid('9002', 200000, '503')]); assert.equal(alone.ok, false); assert.match(alone.why, /more than your cap room/); assert.equal((await group(1, [bid('9002', 200000, '503')], null)).ok, false);
  const small = await group(2, [bid('9002', 2000, '503')]); assert.equal(small.ok, true, small.why); assert.equal(small.lines.length, 1, 'nothing to warn about');
  const spots = await group(2, [bid('9002', 2000)], [{ add_pid: '9001', bid_dollars: 2000 }]); assert.equal(spots.ok, true, spots.why); assert.match(spots.lines[1], /^Together your bids can take you to 31 active players, past 30\. Add a drop to a bid\.$/);
  const none = await group(1, []); assert.deepEqual([none.ok, none.title, none.confirm], [true, 'Cancel group 1', 'Cancel these bids'], none.why); assert.doesNotMatch(JSON.stringify(none), /[Ww]ithdraw/);
});
