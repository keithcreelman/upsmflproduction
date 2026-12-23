// A refresh never takes a page backward: a part that fails keeps its last good answer, with its own time, only while that answer still passes the same
// checks. Also when a refresh may run by itself. Made-up league, no request leaves this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { overlay } from '../src/live/overlay.js';
import { createRefresh } from '../src/live/refresh.js';
import { etClock } from '../src/live/when.js';
import { parts } from '../src/components/ribbon/ribbon.js';
import { injuryRows } from '../src/components/standings/injuries_verified.js';
import { capRoom } from '../src/data/cap_room.js';
import { bracketGame, scoreSoFar } from '../src/components/league/season_model.js';
const EARLY = Date.now() - 60e3, LATE = Date.now(), IDS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(4, '0')), T0 = 1797900000;
// 28 players a team; player 1 of team 1 can be moved to team 2, or a player can be dropped
const people = ({ moved = false, dropped = null } = {}) => IDS.flatMap((team, t) => Array.from({ length: 28 }, (_, i) => ({ id: String(t * 100 + i + 1), team: moved && t === 0 && i === 0 ? '0002' : team, name: `Player, Made ${t}-${i}`, status: i === 27 ? 'taxi' : i === 26 ? 'ir' : 'active' }))).filter((p) => p.id !== dropped);
const rosterStatus = (p) => ({ active: 'ROSTER', ir: 'INJURED_RESERVE', taxi: 'TAXI_SQUAD' })[p.status], charge = (list) => list.reduce((n, p) => n + (p.status === 'active' ? 4000 : p.status === 'ir' ? 2000 : 0), 0) + 3000;
const games = IDS.slice(0, 6).map((a, i) => ({ week: 16, franchiseA: a, franchiseB: IDS[11 - i] }));
const saved = () => Object.freeze({ season: 2026, throughWeek: 14, snapshotDate: '2026-12-22', sourceCommitUtc: '2026-12-22T10:00:00Z', rows: IDS.map((franchiseId) => ({ franchiseId })), matchups: undefined, postseason: { currentWeek: 16, completed: [], upcoming: games },
  rosters: { season: 2026, week: 16, snapshotDate: '2026-12-22', rows: people().map((p) => ({ franchiseId: p.team, playerId: p.id, name: p.name.split(', ').reverse().join(' '), position: 'RB', nflTeam: 'SEA', rosterStatus: rosterStatus(p) })) },
  contracts: { season: 2026, irPercent: 50, rows: [], summaries: IDS.map((franchiseId) => ({ franchiseId, capSetting: 300000, reportedSalary: charge(people().filter((p) => p.team === franchiseId)), subtotals: [] })) },
  market: { rows: [] }, playerScores: { throughWeek: 14, rows: [], lineups: [] }, injuries: { snapshotDate: '2026-12-22', rows: [{ playerId: '5', status: 'Out', detail: null }] }, calendar: { rows: [] },
  draft: { snapshotDate: '2026-12-22', inventory: [] }, transactions: { snapshotDate: '2026-12-22', bidsNotListed: 0, otherAuctionWins: 0, players: [], rows: [{ at: T0, kind: 'blindBid', franchiseId: '0001', partnerId: null, added: ['p2'], removed: [], amount: 1000, byCommissioner: false }] } });
const old = { type: 'BBID_WAIVER', franchise: '0001', timestamp: String(T0), transaction: '2,|1000|' }, trade = { type: 'TRADE', franchise: '0001', franchise2: '0002', timestamp: String(T0 + 60), franchise1_gave_up: '1,', franchise2_gave_up: ',' }, drop = { type: 'FREE_AGENT', franchise: '0003', timestamp: String(T0 + 90), transaction: '|205,' };
const reads = (at, { list = people({ moved: true }), log = [trade, old], hurt = ['3'], score = 175, week = 16, starters = ['2', '3'], why = '' } = {}, change = () => {}) => {
  const ready = (data, more) => ({ state: 'ready', data, readAt: at, why: '', ...more }), teams = IDS.map((id) => ({ id, players: list.filter((p) => p.team === id) }));
  const r = { rosters: ready({ week, teams: teams.map((t) => ({ id: t.id, starters: t.id === '0001' ? starters : null, players: t.players.map((p) => ({ id: p.id, name: p.name, position: 'RB', nflTeam: 'SEA', status: p.status })) })) }, { why }),
    contracts: ready({ salaryCap: 300000, teams: teams.map((t) => ({ id: t.id, salaryTotal: charge(t.players), salariesAgree: true, salariesMissing: 0, players: t.players.map((p) => ({ id: p.id, salary: 4000, years: 1, type: 'Vet-FAA', terms: 'CL 1| TCV 4K| AAV 4K' })) })) }),
    adjustments: ready({ teams: IDS.map((id) => ({ id, total: 3000, rows: [], agrees: true })) }), injuries: ready({ players: Object.fromEntries(list.map((p) => [p.id, hurt.includes(p.id) ? { mfl: { status: 'Questionable' } } : {}])) }),
    transactions: ready({ rows: log }), liveScores: ready({ week: 16, games: games.map((g, i) => [g.franchiseA, g.franchiseB].map((id) => ({ id, started: i === 0, score: i === 0 ? score : 0, playing: 0, toPlay: 9 }))) }) };
  change(r); return r;
};
const down = (...names) => (r) => { for (const n of names) r[n] = { state: 'failed', data: null, readAt: null }; };
const raw = IDS.map((franchiseId, t) => ({ franchiseId, rows: [{ amount: '3000', franchise_id: franchiseId, explanation: `UPS drop penalty Someone Else 3000 id:${t * 100 + 2}_1784395782`, posted: '1784395866' }] }));
/** Two updates in a row, the way the page makes them. */
const twice = (one, two, change) => { const s = saved(), memory = {}, o = { adjustmentRows: raw, memory }, first = overlay(s, reads(EARLY, one), o); assert.deepEqual(first.notUpdated, {}); return [first, overlay(s, reads(LATE, two, change), o)]; };
const hurtIds = (s) => s.injuries.rows.map((r) => r.playerId), scoreOf = (s) => s.liveWeek?.teams.find((t) => t.franchiseId === '0001').points;

test('one failed score read keeps the last score with its own time, and says it wasn’t refreshed', () => {
  const [, next] = twice({}, {}, down('liveScores')); assert.equal(scoreOf(next), 175); assert.equal(next.live.week, EARLY); assert.equal(next.live.teams, LATE); assert.equal(next.liveWeek.readAt, EARLY); assert.equal(next.notUpdated.week, 'not read');
  assert.match(parts(next, LATE), /^Rosters and contracts, moves and injuries updated .* · not in the last update: this week’s scores \(\d+:\d\d [AP]M ET\)$/);
  const [, wrong] = twice({}, {}, (r) => { r.liveScores.data.week = 17; }); assert.equal(scoreOf(wrong), 175); assert.equal(wrong.notUpdated.week, 'week');
  // never read this visit: no score, and still said
  const none = overlay(saved(), reads(LATE, {}, down('liveScores')), { adjustmentRows: raw, memory: {} }); assert.equal(none.liveWeek, undefined); assert.match(parts(none, LATE), /not in the last update: this week’s scores$/);
});
test('failed injuries keep the last list, for the rosters as they are now, never the Dec 22 one', () => {
  const [, same] = twice({}, {}, down('injuries')); assert.deepEqual(hurtIds(same), ['3']); assert.equal(same.live.injuries, EARLY); assert.equal(same.notUpdated.injuries, 'not read');
  const list = people({ moved: true, dropped: '205' }), [, gone] = twice({ hurt: ['3', '205'] }, { list, log: [drop, trade, old] }, down('injuries')); assert.deepEqual(hurtIds(gone), ['3', '205'], 'someone dropped since keeps his listing as a free agent');
  assert.deepEqual(injuryRows(gone).map((r) => r.playerId), ['3'], 'and is off the list of UPS rosters');
});
test('failed moves keep the last log only while it still explains the rosters', () => {
  const [first, same] = twice({}, {}, down('transactions')); assert.equal(first.transactions.rows.length, 2); assert.deepEqual(same.transactions.rows, first.transactions.rows); assert.equal(same.live.moves, EARLY); assert.equal(same.notUpdated.moves, 'not read');
  // a player was dropped after that log was read: it can't explain these rosters, so the saved copy is shown and dated
  const [, moved] = twice({}, { list: people({ moved: true, dropped: '205' }) }, down('transactions')); assert.equal(moved.transactions.rows.length, 1); assert.equal(moved.live.moves, undefined); assert.match(parts(moved, LATE), /not in the last update: moves \(Dec 22, 2026\)/);
});
test('failed rosters keep the last rosters, books and list together, while the scores move on', () => {
  const [first, next] = twice({}, { score: 180 }, down('rosters', 'contracts', 'adjustments')); assert.deepEqual(next.rosters.rows, first.rosters.rows); assert.deepEqual(next.contracts.summaries, first.contracts.summaries); assert.deepEqual(next.adjustments, first.adjustments);
  assert.deepEqual([next.live.teams, next.live.adjustments, next.live.week], [EARLY, EARLY, LATE]); assert.equal(scoreOf(next), 180); assert.equal(next.transactions.rows.length, 2); assert.equal(next.rosters.week, null, 'nothing confirms the week');
  assert.match(parts(next, LATE), /^Moves, injuries and this week’s scores updated .* · not in the last update: rosters and contracts \(/);
});
test('an unknown week stays unknown, and lineups that can’t be read are named', () => {
  const [first, next] = twice({}, { week: null, starters: null }); assert.equal(first.rosters.week, 16); assert.equal(next.rosters.week, null); assert.equal(next.notUpdated.lineups, 'week not read'); assert.deepEqual(next.liveLineups, first.liveLineups); assert.match(parts(next, LATE), /not in the last update: lineups \(/);
  const cold = overlay(saved(), reads(LATE, { week: null, starters: null }), { adjustmentRows: raw }); assert.equal(cold.rosters.week, null); assert.deepEqual(cold.liveLineups.rows, []); assert.match(parts(cold, LATE), /not in the last update: lineups$/);
  const [, lost] = twice({}, { starters: null, why: 'Lineups didn’t load, so starters aren’t shown.' }); assert.equal(lost.rosters.week, 16); assert.equal(lost.notUpdated.lineups, 'not read'); assert.equal(lost.liveLineups.rows.length, 1);
  // a starter who has left the team since: that lineup isn't kept
  const [, traded] = twice({ list: people(), log: [old], starters: ['1', '2'] }, { starters: null, why: 'x' }); assert.deepEqual(traded.liveLineups.rows, []);
  // MFL simply has no lineup for a team: nothing failed
  assert.equal(overlay(saved(), reads(LATE, { starters: null }), { adjustmentRows: raw }).notUpdated.lineups, undefined);
});
test('when only the adjustments fail, everything else updates and no cap total is shown', () => {
  const lose = (r) => { for (const t of r.adjustments.data.teams) Object.assign(t, { total: null, rows: null, agrees: false }); for (const t of r.contracts.data.teams) Object.assign(t, { salaryTotal: null, salariesAgree: false }); };
  for (const [, next] of [twice({}, {}, lose), [null, overlay(saved(), reads(LATE, {}, lose), { adjustmentRows: raw })]]) {
    assert.equal(next.live.teams, LATE); assert.equal(next.notUpdated.teams, undefined); assert.ok(next.notUpdated.adjustments); assert.equal(next.adjustments, undefined);
    for (const franchiseId of IDS) { const c = capRoom({ snapshot: next, franchiseId }); assert.deepEqual([c.room, c.used, c.adjustments], [null, null, null]); assert.ok(c.missing.length); assert.ok(c.active > 0); }
  }
  // loaded but not adding up, or salaries missing as well: refused as before
  const some = (r) => { for (const t of r.contracts.data.teams) t.salaryTotal = null; }, blank = (r) => { lose(r); for (const t of r.contracts.data.teams) t.salariesMissing = 1; }, one = (r) => { lose(r); r.adjustments.data.teams[0].rows = []; };
  for (const change of [some, blank, one]) assert.equal(overlay(saved(), reads(LATE, {}, change), { adjustmentRows: raw }).notUpdated.teams, 'contracts');
});
test('a time from another day says which day', () => {
  const at = (x) => Date.parse(x); assert.equal(etClock(at('2026-12-23T15:00:00Z'), at('2026-12-23T20:00:00Z')), '10:00 AM ET'); assert.equal(etClock(at('2026-12-23T15:00:00Z'), at('2026-12-24T20:00:00Z')), 'Wed Dec 23, 10:00 AM ET');
  assert.equal(etClock(at('2026-12-24T04:59:00Z'), at('2026-12-24T05:01:00Z')), 'Wed Dec 23, 11:59 PM ET', 'the league’s day, not the browser’s');
});
test('a score so far reads the same for a team everywhere', () => {
  const next = overlay(saved(), reads(LATE), { adjustmentRows: raw }); assert.deepEqual(scoreSoFar(next, 16, '0001'), { started: true, points: 175, words: null }); assert.deepEqual(scoreSoFar(next, 16, '0002'), { started: false, points: null, words: 'Not started' }); assert.equal(scoreSoFar(saved(), 16, '0001').words, 'Not played yet');
  const seeds = { rows: IDS.map((franchiseId, i) => ({ franchiseId, seed: String(i + 1), order: i + 1 })) }, s = { ...next, seeds, postseason: { ...next.postseason, upcoming: [{ week: 16, franchiseA: '0001', franchiseB: '0004' }] }, liveWeek: { week: 16, teams: [{ franchiseId: '0001', started: true, points: 175 }, { franchiseId: '0004', started: false, points: null }] } };
  const { game } = bracketGame(s, 16, '0001', '0004'); assert.equal(game.status, 'open'); assert.deepEqual(game.slots.map((x) => [x.franchiseId, x.points, x.result]), [['0004', null, null], ['0001', 175, null]]);
});
test('a tab in view checks again about every five minutes; a hidden one, a send in progress or someone typing does not', async () => {
  let clock = 1e12, tick = null, busy = false, typing = false, asked = 0; const heard = {}, states = [];
  const doc = { visibilityState: 'visible', addEventListener: (n, f) => { heard[n] = f; }, querySelector: () => (busy ? {} : null), get activeElement() { return { matches: () => typing }; } };
  const refresh = createRefresh({ built: saved(), doc, now: () => clock, every: (f) => { tick = f; return 1; }, stop: () => { tick = null; }, onChange: (s) => states.push(s),
    live: { connected: true, reads: { adjustmentRows: () => raw, load: async (name) => { asked++; return reads(clock)[name] ?? null; } } } });
  const after = async (minutes) => { clock += minutes * 60e3; asked = 0; tick?.(); await new Promise((r) => setTimeout(r)); return asked > 0; };
  await refresh.run(); assert.equal(refresh.current().state, 'ready'); assert.equal(await after(4), false); states.length = 0; assert.equal(await after(1), true); assert.ok(states.every((s) => !s.updating), 'no flicker for a check nobody asked for');
  busy = true; assert.equal(await after(6), false); busy = false; typing = true; assert.equal(await after(1), false); typing = false; assert.equal(await after(1), true);
  doc.visibilityState = 'hidden'; heard.visibilitychange(); assert.equal(tick, null); assert.equal(await after(60), false); doc.visibilityState = 'visible'; asked = 0; heard.visibilitychange(); assert.ok(asked > 0, 'coming back asks at once'); assert.ok(tick);
});
test('when nothing at all can be read, the pages stay as they are', async () => {
  let up = true; const doc = { visibilityState: 'visible', addEventListener() {}, querySelector: () => null }, refresh = createRefresh({ built: saved(), doc, every: () => 1, stop() {}, onChange() {}, live: { connected: true, reads: { adjustmentRows: () => raw, load: async (name) => (up ? reads(LATE)[name] ?? null : { state: 'failed', data: null }) } } });
  await refresh.run(); assert.equal(refresh.current().state, 'ready'); up = false; await refresh.run({ force: true }); assert.ok(['stale', 'failed'].includes(refresh.current().state));
});
