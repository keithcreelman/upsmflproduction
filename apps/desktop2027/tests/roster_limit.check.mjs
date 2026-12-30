// How many active players a team may have, by date. The rule, docs/league_context_v1.md:
//   §B1 "It is 35 until the September contract deadline, then 30."  §G4 "Offseason, before the FA Auction: there is no cap ceiling and no roster limit at all."
// Every expected answer is worked out by hand from those two lines. A date or a time that isn't known is said, never guessed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { rosterLimit, rosterFull, ofLimit, needsDrop, SEASON_LIMIT, AUCTION_LIMIT } from '../src/data/roster_limit.js';
import { ceilingApplies } from '../src/data/cap_room.js';
import { checks, effects, newDraft, put } from '../src/data/trade_core.js';
import { leagueAlerts } from '../src/data/alerts_league.js';
import { make } from '../src/data/planner.js';
import { plannerInputs } from '../src/data/planner_inputs.js';
import { addProblem } from '../src/components/market/add.js';
import { bidProblem } from '../src/components/market/bids.js';
import { syncLeagueClock, clearLeagueClock } from '../src/live/league_clock.js';

const [A, B] = ['0001', '0002'];
/** A team of `n` active players at $1,000 each on both sides, on the league's own 2026 dates. */
function league({ now, n = 30, deadline = { start: '2026-09-06', time: '23:59' }, auction = '2026-07-25', finals = '2026-12-31', week = null } = {}) {
  const people = [A, B].flatMap((franchiseId, t) => Array.from({ length: n }, (_, i) => ({ franchiseId, playerId: String(1000 * (t + 1) + i), name: `Player, ${t}-${i}`, position: 'WR', rosterStatus: 'ROSTER' })));
  const row = (key, start, more = {}) => ({ season: 2026, key, basis: 'set', start, ...more });
  return { season: 2026, snapshotDate: now.slice(0, 10), sourceCommitUtc: now, throughWeek: 0, rows: [A, B].map((franchiseId) => ({ franchiseId })), rosters: { week, rows: people }, transactions: { rows: [], players: [] }, playerScores: { throughWeek: 0, rows: [], lineups: [] },
    contracts: { unread: [], rows: people.map((p) => ({ playerId: p.playerId, franchiseId: p.franchiseId, rosterStatus: 'ROSTER', contractStatus: 'Vet-FAA', currentSalary: 1000, remainingYears: 2, term: 2, tcv: 2000, salarySchedule: [1000, 1000], aavSegments: [1000] })), summaries: [A, B].map((franchiseId) => ({ franchiseId, capSetting: 300000, reportedSalary: n * 1000 })) },
    draft: { history: [], inventory: [] }, calendar: { snapshotDate: now.slice(0, 10), rows: [row('freeAgentAuction', auction, { end: '2026-08-04' }), ...(deadline ? [row('contractDeadline', deadline.start, { time: deadline.time ?? null })] : []), row('tradeDeadline', '2026-11-25', { time: '20:00' }), row('finals', finals)] } };
}
const limit = (now, more) => rosterLimit(league({ now, ...more }));
const connected = (fn) => { const was = globalThis.__UPS_BUILD__; globalThis.__UPS_BUILD__ = { network: 'read-only' }; try { return fn(); } finally { clearLeagueClock(); if (was === undefined) delete globalThis.__UPS_BUILD__; else globalThis.__UPS_BUILD__ = was; } };

test('35 until the contract deadline, then 30, to the minute the calendar gives', () => {
  assert.equal(limit('2026-08-20T16:00:00Z').limit, 35); assert.equal(limit('2026-09-06T16:00:00Z').limit, 35, 'noon on the last day');
  assert.equal(limit('2026-09-07T03:58:00Z').limit, 35, '11:58 PM Eastern on September 6'); assert.equal(limit('2026-09-07T03:59:59Z').limit, 35, '11:59 PM runs to the end of the day'); assert.equal(limit('2026-09-07T04:00:00Z').limit, 30, 'midnight'); assert.equal(limit('2026-12-24T17:00:00Z').limit, 30);
  assert.deepEqual([AUCTION_LIMIT, SEASON_LIMIT], [35, 30]);
});
test('a deadline at any other time counts from that minute', () => {
  const nine = { deadline: { start: '2026-09-06', time: '21:00' } }; assert.deepEqual(['2026-09-07T00:59:59Z', '2026-09-07T01:00:00Z'].map((t) => limit(t, nine).limit), [35, 30]);
});
test('data still from last season never answers for the next one: 35 before its deadline, 30 after, not confirmed without a date', () => {
  const s = league({ now: '2026-12-24T17:00:00Z' }); s.throughWeek = 15;
  const at = (iso) => { const l = rosterLimit(s, { at: Date.parse(iso) }); return [l.limit, l.hold, l.applies]; };
  // no 2027 dates yet: a 2026 deadline says nothing about 2027
  assert.deepEqual(at('2026-12-31T17:00:00Z'), [30, 30, true]); assert.deepEqual(at('2027-01-04T17:00:00Z'), [30, 30, true], 'the title game’s week');
  assert.deepEqual(at('2027-01-05T17:00:00Z'), [null, 30, false]); assert.deepEqual(at('2027-08-20T17:00:00Z'), [null, 30, null], 'nobody can say whether the auction has opened');
  const row = (key, start, time = null) => s.calendar.rows.push({ season: 2027, key, basis: 'set', start, time }); row('freeAgentAuction', '2027-07-31', '12:00'); row('contractDeadline', '2027-09-05');
  assert.deepEqual(at('2027-02-01T17:00:00Z'), [35, 35, false], 'no limit binds before the auction'); assert.deepEqual(at('2027-08-20T17:00:00Z'), [35, 35, null], 'the auction is on: whether the limit is back isn’t settled');
  assert.deepEqual(at('2027-09-05T17:00:00Z'), [null, 30, null], 'the day has no hour'); assert.deepEqual(at('2027-09-06T17:00:00Z'), [30, 30, true]); assert.deepEqual(at('2026-10-01T16:00:00Z'), [30, 30, true], 'and 2026 is still 2026');
  assert.deepEqual(['2027-07-30', '2027-07-31'].map((d) => ceilingApplies(s, 2026, d)), [false, null], 'the cap limit isn’t called off once the next auction opens');
  const bare = league({ now: '2026-12-24T17:00:00Z', finals: null }); assert.equal(rosterLimit(bare, { at: Date.parse('2027-01-10T17:00:00Z') }).limit, 30); assert.equal(rosterLimit(bare, { at: Date.parse('2027-02-01T17:00:00Z') }).limit, null);
});
// §G4: no ceiling and no roster limit before the auction; both from its first day. A date nobody has set is never read as "no limit".
test('the cap limit once the season is over: off before the next auction, never called off when its date isn’t known', () => {
  const s = league({ now: '2026-12-24T17:00:00Z' }), at = (d) => [ceilingApplies(s, 2026, d), ceilingApplies(s, 2027, d)];
  assert.deepEqual(at('2026-12-24'), [true, false]); assert.deepEqual(at('2027-01-10'), [false, false], 'the auction is never before June'); assert.deepEqual(at('2027-08-20'), [null, null], 'nobody can say whether it has opened');
  s.calendar.rows.push({ season: 2027, key: 'freeAgentAuction', basis: 'set', start: '2027-07-31' });
  assert.deepEqual(at('2027-07-30'), [false, false]); assert.deepEqual(at('2027-07-31'), [null, null], 'from its start or its end isn’t settled');
});
test('trades on last season’s data: over the cap is only information while the cap is off; accepted by the team when that isn’t confirmed and from the day the 2027 auction opens, measured in 2027', () => {
  // A takes on a $299,000 player: over the $300,000 limit in 2026 and in 2027
  const say = (day, auction, end = null) => { const s = league({ now: `${day}T16:00:00Z`, n: 28 }); if (auction) s.calendar.rows.push({ season: 2027, key: 'freeAgentAuction', basis: 'set', start: auction, end }, { season: 2027, key: 'contractDeadline', basis: 'set', start: '2027-09-05', time: '23:59' });
    const c = s.contracts.rows.find((r) => r.playerId === '2000'); Object.assign(c, { currentSalary: 299000, salarySchedule: [299000, 299000], tcv: 598000 }); s.contracts.summaries.find((x) => x.franchiseId === B).reportedSalary = 27000 + 299000;
    const d = put(put(newDraft([A, B]), A, 'players', '1000', B), B, 'players', '2000', A); return checks(s, d, { me: A, name: (t) => `Team ${t}` }); };
  const cap = (list) => list.filter((c) => c.id === 'cap' && c.team === A)[0], other = (list) => list.filter((c) => c.id === 'cap' && c.team === B)[0];
  const off = cap(say('2027-02-10', '2027-07-31')); assert.equal(off.state, 'info'); assert.match(off.text, /cap doesn’t apply now/);
  const unsure = cap(say('2027-08-20', null)); assert.equal(unsure.state, 'warn'); assert.match(unsure.text, /can’t be confirmed, so it’s treated as on\. You accept this exact amount/);
  const open = say('2027-08-20', '2027-07-31'); assert.equal(cap(open).state, 'warn'); assert.match(cap(open).text, /over the 2027 cap by \$26,000\. The cap may apply during the Free Agent Auction\. You accept this exact amount/);
  const after = cap(say('2027-08-20', '2027-07-31', '2027-08-12')); assert.equal(after.state, 'warn'); assert.match(after.text, /over the 2027 cap by \$26,000\. You accept this exact amount/, 'the auction is over, so the cap applies');
  // under the limit in signed contracts isn't the whole of 2027, so it is never called fine
  assert.equal(other(open).state, 'unknown'); assert.match(other(open).text, /2027/); assert.match(other(open).text, /aren’t included/);
});
test('on the connected site the cap limit goes by the clock, not by how old the copy is', () => connected(() => {
  const s = league({ now: '2027-01-10T17:00:00Z' }), at = (iso) => { syncLeagueClock(Date.parse(iso) / 1000); return ceilingApplies(s, 2026); };
  assert.equal(at('2027-02-10T17:00:00Z'), false); assert.equal(at('2027-08-20T17:00:00Z'), null, 'a January copy read in August');
}));
test('trades after the 2027 auction opens: the roster limit may count until it is over, then it does', () => {
  const say = (day) => { const s = league({ now: `${day}T16:00:00Z`, n: 35 }); s.calendar.rows.push({ season: 2027, key: 'freeAgentAuction', basis: 'set', start: '2027-07-31' }, { season: 2027, key: 'contractDeadline', basis: 'set', start: '2027-09-05', time: '23:59' });
    let d = put(newDraft([A, B]), A, 'players', '1000', B); d = put(put(d, B, 'players', '2000', A), B, 'players', '2001', A); return checks(s, d, { me: A, name: (t) => `Team ${t}` }).find((c) => c.id === 'roster' && c.team === A).text; };
  assert.match(say('2027-02-10'), /doesn’t apply in the off-season/); const during = say('2027-08-20'); assert.match(during, /36 active players, more than the limit of 35\. That limit may apply/); assert.doesNotMatch(during, /too many|has to go/); assert.match(say('2027-09-06'), /36 active players, 6 too many/);
});
test('the cap line never says the limit is off when nobody can say', () => {
  const text = readFileSync(new URL('../src/components/kit/kit.js', import.meta.url), 'utf8'); assert.match(text, /ceilingApplies === false \?/); assert.doesNotMatch(text, /!c\.ceilingApplies/);
});
test('a copy dated by day only is read as that day, Eastern', () => {
  const day = (d) => { const s = league({ now: `${d}T17:00:00Z` }); delete s.sourceCommitUtc; return rosterLimit(s).limit; };
  assert.deepEqual([day('2026-09-06'), day('2026-09-07')], [35, 30]);
});
test('a finished week proves the deadline has passed, even without its date', () => {
  const s = league({ now: '2026-10-01T16:00:00Z', deadline: null }); assert.equal(rosterLimit(s).limit, null); s.throughWeek = 3; assert.equal(rosterLimit(s).limit, 30, 'the deadline is the last Sunday before Week 1 (§C2)');
  assert.equal(rosterLimit(s, { at: Date.parse('2026-08-20T16:00:00Z') }).limit, null, 'it says nothing about an earlier moment');
});
test('a deadline with no time, or no deadline at all, is not confirmed, and a move is held to the smaller number', () => {
  const bare = { deadline: { start: '2026-09-06' } }; assert.equal(limit('2026-09-06T03:59:00Z', bare).limit, 35, 'the night before'); assert.equal(limit('2026-09-07T04:00:00Z', bare).limit, 30, 'the day after');
  for (const l of [limit('2026-09-06T16:00:00Z', bare), limit('2026-08-20T16:00:00Z', { deadline: null })]) { assert.equal(l.limit, null); assert.equal(l.hold, 30); assert.match(l.why, /can’t be confirmed/); }
  const l = limit('2026-08-20T16:00:00Z', { deadline: null }); assert.deepEqual([29, 30, 34, 35].map((n) => rosterFull(n, l)), [false, true, true, true]); assert.equal(ofLimit(31, l), '31, limit not confirmed'); assert.equal(ofLimit(31, limit('2026-08-20T16:00:00Z')), '31 of 35');
  assert.equal(rosterLimit(null).limit, null); assert.equal(rosterLimit({ season: 2026, snapshotDate: '2026-08-20' }).limit, null);
});
test('the limit applies from the end of the auction to the end of the title game’s week, not in the off-season, and isn’t settled during the auction', () => {
  assert.deepEqual(['2026-07-24', '2026-07-25', '2026-08-04', '2026-08-05', '2026-12-24', '2027-01-04', '2027-01-05'].map((d) => limit(`${d}T17:00:00Z`).applies), [false, null, null, true, true, true, false]);
  assert.equal(limit('2026-08-20T17:00:00Z', { auction: null }).applies, null, 'an unknown date is not a yes or a no');
});
test('the connected site goes by the league’s clock, never by this computer’s', () => connected(() => {
  const s = league({ now: '2026-09-01T16:00:00Z' }), at = (iso) => { syncLeagueClock(Date.parse(iso) / 1000); return rosterLimit(s).limit; };
  clearLeagueClock(); assert.equal(rosterLimit(s).limit, null, 'the league hasn’t said the time, and the copy is from before the deadline');
  assert.equal(rosterLimit(league({ now: '2026-10-01T16:00:00Z' })).limit, 30, 'a copy from after the deadline settles it: time only goes forward');
  assert.equal(at('2026-09-06T16:00:00Z'), 35); assert.equal(at('2026-09-07T04:30:00Z'), 30);
}));
test('Market: a full roster needs a drop at 35 in August and at 30 after the deadline', () => {
  for (const [now, n, full] of [['2026-08-20T16:00:00Z', 30, false], ['2026-08-20T16:00:00Z', 34, false], ['2026-08-20T16:00:00Z', 35, true], ['2026-10-01T16:00:00Z', 29, false], ['2026-10-01T16:00:00Z', 30, true]]) {
    const need = needsDrop(n, limit(now)); assert.equal(Boolean(need), full, `${n} on ${now}`);
    assert.equal(/roster is full/.test(addProblem({ drop: '', room: 50000, full: need })), full); assert.equal(/roster is full/.test(bidProblem({ amount: 1000, drop: '', room: 50000, full: need, taken: false })), full);
  }
  const unsure = needsDrop(31, limit('2026-08-20T16:00:00Z', { deadline: null })); for (const say of [addProblem({ drop: '', room: 50000, full: unsure }), bidProblem({ amount: 1000, drop: '', room: 50000, full: unsure, taken: false })]) { assert.match(say, /can’t be confirmed/); assert.match(say, /drop/); }
  assert.equal(addProblem({ drop: '1', room: 50000, full: unsure }), '', 'with a drop nothing is in doubt');
});
test('trades: 31 is fine in August and one too many in October; in the off-season it is said but the limit doesn’t apply', () => {
  // A sends one player and gets two
  const say = (now, n, more) => { const s = league({ now, n, ...more }); let d = put(newDraft([A, B]), A, 'players', '1000', B); d = put(put(d, B, 'players', '2000', A), B, 'players', '2001', A); assert.equal(effects(s, d)[A].roster.after, n + 1); return checks(s, d, { me: A, name: (t) => `Team ${t}` }).filter((c) => c.id === 'roster' && c.team === A); };
  assert.deepEqual(say('2026-08-20T16:00:00Z', 30), []); assert.match(say('2026-08-20T16:00:00Z', 35)[0].text, /36 active players, 1 too many/);
  assert.match(say('2026-10-01T16:00:00Z', 30)[0].text, /31 active players, 1 too many/);
  const [x] = say('2026-08-20T16:00:00Z', 30, { deadline: null }); assert.equal(x.state, 'unknown'); assert.match(x.text, /can’t be confirmed/);
  const [off] = say('2027-01-10T16:00:00Z', 30); assert.equal(off.state, 'warn'); assert.match(off.text, /doesn’t apply in the off-season/); assert.doesNotMatch(off.text, /has to go/);
});
test('alerts and the plan: nobody is told to cut to 30 before the deadline', () => {
  const alerts = (now, n, more) => { const v = leagueAlerts({ ...league({ now, n, week: 1, ...more }), matchups: [], postseason: { currentWeek: 1, completed: [], upcoming: [] }, live: { teams: Date.parse(now) }, notUpdated: {} }, A); return [v.required.find((x) => x.key === 'roster')?.title ?? null, v.checks.find((c) => c.key === 'roster').state]; };
  assert.deepEqual(alerts('2026-08-20T16:00:00Z', 35), [null, 'ran']); assert.deepEqual(alerts('2026-08-20T16:00:00Z', 36), ['1 player over the active roster limit', 'ran']); assert.deepEqual(alerts('2026-10-01T16:00:00Z', 31), ['1 player over the active roster limit', 'ran']);
  assert.deepEqual(alerts('2026-08-20T16:00:00Z', 31, { deadline: null }), [null, 'failed'], 'not confirmed never reads as clear'); assert.deepEqual(alerts('2026-08-20T16:00:00Z', 36, { deadline: null }), ['1 player over the active roster limit', 'ran'], '36 is too many either way');
  const room = (now, more) => plannerInputs(league({ now, n: 33, ...more }), { franchiseId: A }).most;
  assert.deepEqual([room('2026-08-20T16:00:00Z'), room('2026-10-01T16:00:00Z'), room('2026-08-20T16:00:00Z', { deadline: null })], [35, 30, null]);
  const D = plannerInputs(league({ now: '2026-08-20T16:00:00Z', deadline: null }), { franchiseId: A }); assert.ok(D.missing.some((t) => /active roster limit/.test(t)));
  // calling a taxi player up takes 32 to 33: fine at 35, refused at 30 and while nobody can say which it is
  const callUp = (now, more, about = /active roster/) => { const s = league({ now, n: 32, ...more }); s.rosters.rows.push({ franchiseId: A, playerId: '9001', name: 'Taxi, T', position: 'LB', rosterStatus: 'TAXI_SQUAD' }); s.contracts.rows.push({ ...s.contracts.rows[0], playerId: '9001', rosterStatus: 'TAXI_SQUAD', contractStatus: 'Rookie-Draft' }); return make(plannerInputs(s, { franchiseId: A })).evaluate({ moves: [{ k: 'up', id: '9001' }] }).stop.filter((t) => /The most allowed (is|after)/.test(t) && about.test(t)); };
  assert.deepEqual(callUp('2026-08-20T16:00:00Z'), []); assert.match(callUp('2026-10-01T16:00:00Z')[0], /33 on the active roster this season\. The most allowed is 30/);
  // before the deadline the season being planned is this one, so the 30 the team has to come down to is what the plan is held to
  assert.match(callUp('2026-08-20T16:00:00Z', { deadline: null }, /players for 2026/)[0], /33 players for 2026\. The most allowed after the contract deadline is 30/);
});
test('no page keeps its own number: 30 and 35 are written once', () => {
  const root = new URL('../src/', import.meta.url), files = readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.js') && !/^(live\/phone|live_rooms)\//.test(f));
  assert.deepEqual(files.filter((f) => /ACTIVE_ROSTER_LIMIT/.test(readFileSync(new URL(f, root), 'utf8'))), []);
});
