// The other ways to look at a trade, saved drafts, and the action a draft becomes. Expected answers are worked out by hand from the league's lineup rules
// (18 starters: QB 1-2, RB and WR 2-5, TE 1-4, nine of them and one flex spot in all on offense besides the kicker and punter; DL, LB and DB 2-3 each, seven in all).
import test from 'node:test';
import assert from 'node:assert/strict';
import { lineupBefore, laterYears, factsOf, changedSince, stillHeld, counterChanges } from '../src/data/trade_views.js';
import { newDraft, put, putSalary, putExtension, fromSides } from '../src/data/trade_core.js';
import { tradeAction, isThreeOnList, tradeAddress, viewHref } from '../src/components/market/trade_math.js';
import { isExpired } from '../src/components/market/trade_offers.js';

const player = (id, team, pos, ppg, more = {}) => ({ id, franchiseId: team, rosterStatus: 'ROSTER', pos, ppg, contract: { remainingYears: 1 }, ...more });
// team 0001 fills every spot: 9 on offense (QB 20, QB 18, RB 10 ×3, WR 10 ×3, TE 8), PK 5, PN 4, DL 6 6, LB 7 7 7, DB 5 5
const FULL = [['QB', 20], ['QB', 18], ['RB', 10], ['RB', 10], ['RB', 10], ['WR', 10], ['WR', 10], ['WR', 10], ['TE', 8], ['PK', 5], ['PN', 4], ['DL', 6], ['DL', 6], ['LB', 7], ['LB', 7], ['LB', 7], ['DB', 5], ['DB', 5]];
const league = (extra = []) => { const players = [...FULL.map(([p, n], i) => player(`a${i}`, '0001', p, n)), ...FULL.map(([p, n], i) => player(`b${i}`, '0002', p, n)), ...extra]; return { season: 2026, players, byId: new Map(players.map((p) => [p.id, p])) }; };
test('best lineup before and after: legal lineups only, past averages only, and nobody without a score is counted as zero', () => {
  const x = league([player('c1', '0001', 'WR', 9), player('c2', '0002', 'TE', null), player('c3', '0002', 'RB', 30, { rosterStatus: 'INJURED_RESERVE' })]), sum = FULL.reduce((n, [, p]) => n + p, 0);
  const d = put(put(newDraft(['0001', '0002']), '0001', 'players', 'a5', '0002'), '0002', 'players', 'c3', '0001'), e = lineupBefore(x, d); assert.equal(e.spots, 18);
  assert.equal(e.teams['0001'].before.points, sum); assert.equal(e.teams['0001'].before.filled, 18);
  assert.equal(e.teams['0001'].after.points, sum - 10 + 30, 'the injured back arrives active and takes the open flex spot'); assert.equal(e.teams['0002'].before.points, sum, 'injured reserve isn’t in a lineup'); assert.equal(e.teams['0002'].before.unscored, 1);
  // team 0002 gets a fourth WR worth 10 for the flex; its worst flexible starter is an 8-point TE, which the rules need, so a 10 gives way to a 10
  assert.equal(e.teams['0002'].after.points, sum);
  const gone = lineupBefore(x, put(put(newDraft(['0001', '0002']), '0001', 'players', 'a9', '0002'), '0002', 'players', 'c2', '0001')).teams['0001'].after; assert.equal(gone.filled, 17, 'no kicker left: the spot stays empty'); assert.equal(gone.points, sum - 5);
  assert.equal(lineupBefore({ ...x, season: 2031 }, d).ok, false, 'a season whose lineup rules aren’t known gets no number');
});
test('later years: contract years past this season, an extension’s years added, and a contract that isn’t known stays unknown', () => {
  const x = league([player('c1', '0001', 'WR', 9, { contract: { remainingYears: 3 } }), player('c2', '0002', 'TE', 1, { contract: null })]); let d = newDraft(['0001', '0002']);
  for (const [t, id, to] of [['0001', 'c1', '0002'], ['0001', 'a0', '0002'], ['0002', 'c2', '0001']]) d = put(d, t, 'players', id, to); d = put(putExtension(d, 'a0', 2), '0002', 'picks', 'f2027-1-0002', '0001');
  assert.deepEqual(laterYears(x, d)['0001'], { players: [{ id: 'c1', coming: false, years: 2 }, { id: 'a0', coming: false, years: 2 }, { id: 'c2', coming: true, years: null }], picks: [{ ref: 'f2027-1-0002', coming: true }] });
});
test('a saved draft: who left, a new salary or length, and only what is still held comes back', () => {
  const s = (team, pay, holder) => ({ contracts: { rows: [{ playerId: '1', currentSalary: pay, remainingYears: 2 }, { playerId: '2', currentSalary: 5000, remainingYears: 1 }] }, rosters: { rows: [{ playerId: '1', franchiseId: '0001' }, { playerId: '2', franchiseId: team }] }, draft: { inventory: [{ year: 2027, round: 1, originalFranchiseId: '0002', holderFranchiseId: holder }] } });
  let d = put(put(newDraft(['0001', '0002']), '0001', 'players', '1', '0002'), '0002', 'players', '2', '0001'); d = put(d, '0002', 'picks', 'f2027-1-0002', '0001'); d = putExtension(d, '2', 1);
  const was = factsOf(s('0002', 10000, '0002'), d), now = s('0003', 12000, '0004'); assert.deepEqual(changedSince(was, factsOf(s('0002', 10000, '0002'), d)), []);
  assert.deepEqual(changedSince(was, factsOf(now, d)).map((c) => [c.ref, c.what, c.was, c.now]), [['p1', 'pay', 10000, 12000], ['p2', 'left', '0002', '0003'], ['f2027-1-0002', 'left', '0002', '0004']]);
  const kept = stillHeld(now, d); assert.deepEqual(Object.keys(kept.draft.gives['0001'].players), ['1']); assert.deepEqual([kept.draft.gives['0002'].players, kept.draft.gives['0002'].picks, kept.draft.ext], [{}, {}, {}]); assert.equal(kept.gone.length, 2); assert.equal(Object.keys(d.ext).length, 1, 'the saved draft itself isn’t changed');
});
test('a counter lists exactly what it changes from the offer', () => {
  const side = (players, salary = 0) => ({ players, picks: [], salary }), first = fromSides('0001', '0002', { mine: side(['1']), theirs: side(['2', '3'], 2000) }); assert.deepEqual(counterChanges(first, first), { added: [], removed: [], salary: [], extensions: [] });
  const c = counterChanges(first, putExtension(fromSides('0001', '0002', { mine: side(['1', '4']), theirs: side(['2'], 1000) }), '4', 1)); assert.deepEqual(c, { added: [{ ref: 'p4', from: '0001' }], removed: [{ ref: 'p3', from: '0002' }], salary: [{ from: '0002', was: 2000, now: 1000 }], extensions: [{ playerId: '4', years: 1, from: '0001' }] });
});
test('what a draft becomes: two teams an offer, three teams a three-team trade with every destination, extensions named by who makes them', () => {
  const two = tradeAction(putExtension(fromSides('0001', '0002', { mine: { players: ['1'], picks: ['f2027-2-0003'], salary: 2000 }, theirs: { players: ['2'], picks: [], salary: 0 }, note: ' hi ' }), '1', 2));
  assert.deepEqual(two, { id: 'trade_offer', args: { to: '0002', give: ['P_1', 'FP_0003_2027_2'], get: ['P_2'], capGive: 2, capGet: 0, note: 'hi', ext: [{ playerId: '1', from: '0001', to: '0002', years: 2 }] } });
  let d = newDraft(['0001', '0002', '0003']); for (const [t, id, to] of [['0001', '1', '0002'], ['0002', '2', '0003'], ['0003', '3', '0001']]) d = put(d, t, 'players', id, to); d = putSalary(d, '0002', '0003', 4000);
  const three = tradeAction(d); assert.equal(three.id, 'three_team_trade'); assert.deepEqual(three.args, { teams: ['0002', '0003'], legs: [{ from: '0001', to: '0002', tokens: ['P_1'], cap: 0 }, { from: '0002', to: '0003', tokens: ['P_2'], cap: 4 }, { from: '0003', to: '0001', tokens: ['P_3'], cap: 0 }], note: '' });
  const listed = [{ over: false, startedBy: '0001', legs: [{ from: '0001', to: '0002', refs: ['p1'] }, { from: '0002', to: '0003', refs: ['p2', 'm4000'] }, { from: '0003', to: '0001', refs: ['p3'] }] }]; assert.ok(isThreeOnList(listed, d)); assert.ok(!isThreeOnList([{ ...listed[0], startedBy: '0002' }], d)); assert.ok(!isThreeOnList(listed, put(d, '0003', 'players', '3', '0002')));
  for (const v of ['builder', 'offers', 'block', 'history']) assert.equal(tradeAddress(viewHref(v)).view, v); assert.deepEqual(tradeAddress(viewHref('block', '55')), { view: 'block', playerId: '55' });
});
test('an offer still open at the deadline has expired; one made before it isn’t until trading closes, and one made after it reopens stands', () => {
  // the ruled deadline: Wednesday, November 25, 2026, 8:00 PM Eastern (01:00 UTC the next day)
  const w = (state) => ({ state, deadline: '2026-11-25', time: '20:00' }), before = Date.parse('2026-11-26T00:59:00Z'), after = Date.parse('2027-01-06T15:00:00Z');
  assert.deepEqual([isExpired(w('open'), before), isExpired(w('closed'), before), isExpired(w('offseason'), before), isExpired(w('offseason'), after), isExpired(w('closed'), null)], [false, true, true, false, false]);
});
