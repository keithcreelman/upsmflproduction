// The live update: what the league answers replaces the saved copy only when it is whole and adds up. Made-up league, no request leaves this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { overlay } from '../src/live/overlay.js';
import { capRoom } from '../src/data/cap_room.js';
const AT = Date.parse('2026-12-23T15:00:00Z'), IDS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(4, '0')), ready = (data) => ({ state: 'ready', data, readAt: AT });
const people = (move = false) => IDS.flatMap((team, t) => Array.from({ length: 28 }, (_, i) => ({ id: String(t * 100 + i + 1), team: move && t === 0 && i === 0 ? '0002' : team, name: `Player, Made ${t}-${i}`, status: i === 27 ? 'taxi' : i === 26 ? 'ir' : 'active', salary: 4000 })));
const contract = (p) => ({ playerId: p.id, franchiseId: p.team, rosterStatus: { active: 'ROSTER', ir: 'INJURED_RESERVE', taxi: 'TAXI_SQUAD' }[p.status], currentSalary: 4000, salarySchedule: [4000, null, null], remainingYears: 1, term: 1, contractStatus: 'Vet-FAA', tcv: 4000, aavSegments: [4000] });
const ADJUST = 3000, salary = (list) => list.reduce((n, p) => n + (p.status === 'active' ? 4000 : p.status === 'ir' ? 2000 : 0), 0) + ADJUST;
const saved = () => Object.freeze({ season: 2026, throughWeek: 14, snapshotDate: '2026-12-22', sourceCommitUtc: '2026-12-22T10:00:00Z', rows: IDS.map((franchiseId) => ({ franchiseId })), postseason: { currentWeek: 16 },
  rosters: { season: 2026, week: 16, rows: people().map((p) => ({ franchiseId: p.team, playerId: p.id, name: p.name.split(', ').reverse().join(' '), position: 'RB', nflTeam: 'SEA', rosterStatus: contract(p).rosterStatus })) },
  contracts: { season: 2026, irPercent: 50, rows: people().map(contract), summaries: IDS.map((franchiseId) => ({ franchiseId, capSetting: 300000, reportedSalary: salary(people().filter((p) => p.team === franchiseId)), subtotals: [] })) },
  market: { rows: [{ playerId: '9001', name: 'Free Agent', position: 'TE' }] }, playerScores: { throughWeek: 14, rows: [], lineups: [] }, injuries: { rows: [] }, calendar: { rows: [] } });
const reads = (list = people(), change = () => {}) => {
  const teams = IDS.map((id) => ({ id, players: list.filter((p) => p.team === id) }));
  const r = { rosters: { week: 16, teams: teams.map((t) => ({ id: t.id, players: t.players.map((p) => ({ id: p.id, name: p.name, position: 'RB', nflTeam: 'SEA', status: p.status })) })) },
    contracts: { salaryCap: 300000, teams: teams.map((t) => ({ id: t.id, salaryTotal: salary(t.players), salariesAgree: true, salariesMissing: 0, players: t.players.map((p) => ({ id: p.id, salary: p.salary, years: 1, type: 'Vet-FAA', terms: 'CL 1| TCV 4K| AAV 4K' })) })) },
    injuries: { players: Object.fromEntries(list.map((p) => [p.id, {}])) }, adjustments: { teams: IDS.map((id) => ({ id, total: ADJUST, agrees: true, unread: 0, rows: [] })) },
    liveScores: { week: 16, games: Array.from({ length: 6 }, (_, i) => [0, 1].map((j) => ({ id: IDS[i * 2 + j], started: i === 0, score: i === 0 ? 10.5 : 0, playing: 0, toPlay: 9 }))) } };
  change(r); return Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v && v.state ? v : ready(v)]));
};
const entries = (id = 1) => ({ adjustmentRows: IDS.map((franchiseId) => ({ franchiseId, rows: [{ amount: '3000', franchise_id: franchiseId, explanation: `UPS drop penalty Someone Else 3000 id:${id}_1784395782`, posted: '1784395866' }] })) });

test('a whole answer replaces the saved copy and leaves the saved copy untouched', () => {
  const before = saved(), frozen = JSON.stringify(before), next = overlay(before, reads(people(true)), entries());
  assert.deepEqual(next.notUpdated, {}); assert.notEqual(next, before); assert.equal(JSON.stringify(before), frozen);
  assert.equal(next.rosters.rows.find((r) => r.playerId === '1').franchiseId, '0002');
  assert.deepEqual(Object.values(next.live), Array(4).fill(AT));
  for (const franchiseId of ['0001', '0002']) { const c = capRoom({ snapshot: next, franchiseId }); assert.equal(c.room, 300000 - c.used); assert.equal(c.adjustments, ADJUST); assert.deepEqual(c.missing, []); }
});
test('an answer that is missing, short, repeated or wrong keeps the earlier copy and says so', () => {
  const before = saved();
  const broken = [(r) => { r.rosters = { state: 'failed' }; }, (r) => { r.contracts = { state: 'stale', data: {}, readAt: AT }; }, (r) => { r.rosters.teams.pop(); }, (r) => { r.rosters.teams[0].players = []; }, (r) => { r.contracts.teams[0].players.pop(); },
    (r) => { r.rosters.teams[1].players.push(r.rosters.teams[0].players[0]); }, (r) => { for (const t of r.contracts.teams) t.salaryTotal = null; }, (r) => { for (const t of r.contracts.teams) for (const p of t.players) p.terms = 'new wording'; }];
  for (const change of broken) { const next = overlay(before, reads(undefined, change), entries()); assert.ok(next.notUpdated.teams, String(change)); assert.equal(next.rosters, before.rosters, String(change)); assert.equal(next.contracts, before.contracts); assert.equal(next.live.teams, undefined); }
});
test('one blank contract affects that player and that team’s cap only', () => {
  const next = overlay(saved(), reads(undefined, (r) => { Object.assign(r.contracts.teams[0].players[0], { type: null, terms: null, years: null }); }), entries()), now = capRoom({ snapshot: next, franchiseId: '0001' });
  assert.equal(next.notUpdated.teams, undefined); assert.ok(!next.contracts.rows.some((r) => r.playerId === '1')); assert.ok(next.rosters.rows.some((r) => r.playerId === '1'));
  assert.equal(now.room, 300000 - now.used); assert.equal(now.active, null); assert.equal(capRoom({ snapshot: next, franchiseId: '0001', season: 2027 }).room, null); assert.equal(capRoom({ snapshot: next, franchiseId: '0002' }).adjustments, ADJUST);
  const cost = overlay(saved(), reads(undefined, (r) => { Object.assign(r.contracts.teams[0], { salaryTotal: null, salariesMissing: 1 }); r.contracts.teams[0].players[0].salary = null; }), entries()), gone = capRoom({ snapshot: cost, franchiseId: '0001' });
  assert.equal(gone.room, null); assert.ok(gone.missing.length); assert.notEqual(capRoom({ snapshot: cost, franchiseId: '0002' }).room, null);
});
test('cap entries: a name comes from the player ID, never from the entry’s text, and a list that doesn’t add up isn’t shown', () => {
  const next = overlay(saved(), reads(), entries()), [item] = next.adjustments.teams[0].items;
  assert.equal(item.playerName, 'Made 0-0 Player'); assert.equal(item.posted, '2026-07-18'); assert.doesNotMatch(JSON.stringify(next.adjustments), /Someone Else/);
  assert.equal(overlay(saved(), reads(), entries(777777)).adjustments.teams[0].items[0].playerName, null);
  const off = entries(); off.adjustmentRows[0].rows[0].amount = '2000'; assert.ok(!overlay(saved(), reads(), off).adjustments.teams.some((t) => t.franchiseId === '0001'));
  assert.ok(overlay(saved(), reads()).notUpdated.adjustments);
});
test('live scores: only for the week being played, and a team that hasn’t started has no score, not zero', () => {
  const next = overlay(saved(), reads(), entries()), of = (id) => next.liveWeek.teams.find((t) => t.franchiseId === id);
  assert.equal(of('0001').points, 10.5); assert.equal(of('0003').points, null);
  assert.ok(overlay(saved(), reads(undefined, (r) => { r.liveScores.week = 15; }), entries()).notUpdated.week);
});
test('this week’s starters are kept only for teams MFL has a lineup from', () => {
  const next = overlay(saved(), reads(undefined, (r) => { r.rosters.teams[0].starters = ['1', '2']; r.rosters.teams[1].starters = null; }), entries());
  assert.deepEqual(next.liveLineups.rows, [{ franchiseId: '0001', starters: ['1', '2'] }]); assert.equal(next.liveLineups.week, 16); assert.equal(saved().liveLineups, undefined);
});
const T0 = 1797900000, move = (at, type, franchise, rest) => ({ type, franchise, timestamp: String(at), ...rest });
const withMoves = () => ({ ...saved(), draft: { snapshotDate: '2026-12-22', inventory: IDS.map((id) => ({ year: 2027, round: 1, originalFranchiseId: id, holderFranchiseId: id })) },
  transactions: { snapshotDate: '2026-12-22', bidsNotListed: 0, otherAuctionWins: 0, players: [], rows: [{ at: T0, kind: 'blindBid', franchiseId: '0001', partnerId: null, added: ['p2'], removed: [], amount: 1000, byCommissioner: false }] } });
const old = move(T0, 'BBID_WAIVER', '0001', { transaction: '2,|1000|' });
test('new league moves are added only when undoing them gives back the saved rosters', () => {
  // player 1 and a 2027 pick go from 0001 to 0002; the live rosters already show it
  const trade = move(T0 + 60, 'TRADE', '0001', { franchise2: '0002', franchise1_gave_up: '1,FP_0001_2027_1,', franchise2_gave_up: ',' });
  const run = (log, list = people(true)) => overlay(withMoves(), reads(list, (r) => { r.transactions = { rows: log }; }), entries());
  const good = run([trade, old]);
  assert.equal(good.notUpdated.moves, undefined); assert.equal(good.live.moves, AT); assert.equal(good.transactions.rows.length, 2); assert.equal(good.transactions.rows[0].kind, 'trade');
  assert.equal(good.draft.inventory.find((p) => p.originalFranchiseId === '0001').holderFranchiseId, '0002'); assert.equal(good.transactions.players.find((p) => p.playerId === '1').name, 'Made 0-0 Player');
  // the trade is missing, happened after the rosters were read, lost an old record, sent a pick it didn't hold, or can't be understood
  const pick = { ...trade, franchise1_gave_up: '1,FP_0005_2027_1,' };
  for (const [log, list] of [[[old]], [[trade, old], people()], [[trade]], [[pick, old]], [[{ ...trade, type: 'NEW_KIND' }, old]], [[{ ...trade, timestamp: String(T0 - 5) }, old]]]) {
    const kept = run(log, list); assert.ok(kept.notUpdated.moves, JSON.stringify(log)); assert.equal(kept.transactions.rows.length, 1); assert.equal(kept.draft.inventory[0].holderFranchiseId, '0001'); assert.ok(kept.live.teams, 'the rest still updates');
  }
});
