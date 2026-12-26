// The example an empty trade builder opens with, and a plan as a link. Expected answers are worked out by hand from the made-up rosters below.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleTrade, shareCode, readShared, asMine, SHARED } from '../src/components/market/trade_sample.js';
import { newDraft, put, putSalary, putExtension } from '../src/data/trade_core.js';

const A = '0001', B = '0002', C = '0003', known = [A, B, C];
const row = (playerId, franchiseId, currentSalary, remainingYears, more = {}) => ({ playerId, franchiseId, rosterStatus: 'ROSTER', currentSalary, remainingYears, contractStatus: 'Vet-FAA', salarySchedule: [currentSalary, remainingYears > 1 ? currentSalary + 2000 : null, null], ...more });
const league = (deadline) => ({ season: 2026, snapshotDate: '2026-12-01', calendar: { rows: [{ season: 2026, key: 'tradeDeadline', start: deadline, time: '20:00' }, { season: 2026, key: 'finals', start: '2026-12-31' }] },
  contracts: { rows: [row('11', A, 60000, 1), row('12', A, 41000, 2), row('13', A, 90000, 3, { rosterStatus: 'TAXI_SQUAD' }), row('21', B, 30000, 2), row('22', B, 30000, 2), row('31', C, 5000, 2)] },
  draft: { inventory: [{ year: 2027, round: 2, originalFranchiseId: B, holderFranchiseId: A }, { year: 2028, round: 1, originalFranchiseId: A, holderFranchiseId: A }] } });

test('the example: highest-paid active player who can be traded now, the earliest pick, and the most traded salary allowed', () => {
  const open = sampleTrade(league('2026-12-15'), [A, B]); assert.deepEqual(open.gives[A], { players: { 11: B }, picks: { 'f2027-2-0002': B }, salary: { [B]: 30000 } }); assert.deepEqual(open.gives[B], { players: { 21: A }, picks: {}, salary: {} }, 'a tie goes to the lower player number');
  // after the deadline a contract that ends this season can't move, and traded salary is half of this season's $41,000 in whole thousands, because the trade counts this season
  const shut = sampleTrade(league('2026-11-25'), [A, B]); assert.deepEqual(shut.gives[A], { players: { 12: B }, picks: { 'f2027-2-0002': B }, salary: { [B]: 20000 } });
  const ring = sampleTrade(league('2026-12-15'), [A, B, C]); assert.deepEqual([ring.gives[A].players, ring.gives[B].players, ring.gives[C].players], [{ 11: B }, { 21: C }, { 31: A }]);
  assert.equal(sampleTrade({ ...league('2026-12-15'), contracts: { rows: [row('11', A, 60000, 1)] } }, [A, B]), null, 'no example is better than a half-made one');
});
test('a plan as a link: numbers only, no note, and nothing is shown unless every part can be read', () => {
  let d = newDraft([A, B, C], { note: 'Between us', who: A, saved: 'x1' }); for (const [t, k, w, to] of [[A, 'players', '11', B], [B, 'picks', 'f2027-2-0002', C], [C, 'players', '31', A]]) d = put(d, t, k, w, to); d = putExtension(putSalary(d, A, B, 21000), '31', 1);
  const code = shareCode(d); assert.doesNotMatch(code, /Between|x1/); const back = readShared(SHARED + code, known); assert.deepEqual([back.teams, back.gives, back.ext, back.note, back.who], [d.teams, d.gives, d.ext, '', null]);
  for (const bad of ['', '0001', '0001.0001', '0001.0009', `${code}~0001.0002.zz`, `${code}~0001.0003`, code.replace('s21000', 's21500'), code.replace('x.31.1', 'x.99.1'), code.replace('x.31.1', 'x.31.3'), `${code}<b>`]) assert.equal(readShared(SHARED + bad, known), null, bad);
  assert.equal(readShared('#/market/trade-war-room', known), null);
  assert.deepEqual(asMine(back, C).teams, [C, A, B]); assert.deepEqual(asMine(back, C).gives[A], d.gives[A]); assert.equal(asMine(readShared(SHARED + shareCode(sampleTrade(league('2026-12-15'), [A, B])), known), C), null, 'a plan between two other teams is only looked at');
});
