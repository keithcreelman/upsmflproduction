// The one trade answer Market and Front Office share, with made-up teams and answers worked out by hand from docs/league_context_v1.md:
// §A6 (what may be traded, half the salary, the cap at accept, three teams), §C4 (extensions), §C2 and §C3 (loaded and three-year limits).
import test from 'node:test';
import assert from 'node:assert/strict';
import { newDraft, put, take, putSalary, putExtension, withTeams, overKey, mustAccept, legs, salaryLimit, extensionOf, effects, checks, firstProblem, tradeWindow, toPlan, fromPlan, isEmpty, giverOf } from '../src/data/trade_core.js';
import { officeTeam, extensionPrice } from '../src/data/cap_team.js';
import { capRoom } from '../src/data/cap_room.js';
import { AFTER_SEASON, afterSeason, CAP_DATES, capApplies, capNow, capYear } from '../src/data/trade_season.js';
import { make } from '../src/data/planner.js';
import { plannerInputs } from '../src/data/planner_inputs.js';

const [A, B, C] = ['0001', '0002', '0003'], CAP = 300000, K = 1000;
// id: [team, position, status, roster status, salaries in $K for the years left, term, averages]
const DEALS = {
  a1: [A, 'RB', 'Vet-FAA', 'ROSTER', [21, 21]], a2: [A, 'WR', 'Vet-FAA', 'ROSTER', [17], 2], a3: [A, 'DL', 'Vet-FAA', 'INJURED_RESERVE', [10, 10]], a4: [A, 'LB', 'Rookie-Draft', 'TAXI_SQUAD', [8, 8]], a5: [A, 'QB', 'Tag', 'ROSTER', [40], 1],
  b1: [B, 'WR', 'Vet-FAA', 'ROSTER', [30], 2], b2: [B, 'TE', 'Vet-FAA', 'ROSTER', [9, 9, 9]], b3: [B, 'RB', 'Rookie-Draft', 'ROSTER', [6], 3], b4: [B, 'DB', 'Vet-FAA', 'ROSTER', [5], 2],
  c1: [C, 'TE', 'Vet-FAA', 'ROSTER', [15, 15]], c2: [C, 'WR', 'Vet-FAA', 'ROSTER', [3], 1],
};
const IDS = Object.keys(DEALS), num = (id) => String(1000 + IDS.indexOf(id)), at = (iso) => Date.parse(iso) / 1000;
const move = (when, kind, franchiseId, partnerId, added) => ({ at: at(when), kind, franchiseId, partnerId, added: added.map((x) => `p${num(x)}`), removed: [], amount: null, byCommissioner: false });
/** used: what MFL has each team at in all. Without it, exactly its salaries. */
function league({ now = '2026-11-20T15:00:00Z', used = {}, more = {}, moves = [move('2026-11-10T15:00:00Z', 'trade', A, B, ['a2']), move('2026-11-10T15:00:00Z', 'trade', B, C, ['b1'])], finals = '2026-12-31' } = {}) {
  const deals = { ...DEALS, ...more }, keys = Object.keys(deals);
  const contract = (id) => { const [franchiseId, , contractStatus, rosterStatus, pay, term = pay.length, tcv] = deals[id]; const y = pay.map((n) => n * K);
    return { playerId: more[id] ? id : num(id), franchiseId, contractStatus, rosterStatus, currentSalary: y[0], remainingYears: y.length, term, salarySchedule: y, tcv: tcv ?? y.reduce((a, b) => a + b, 0) + (term - y.length) * y[0], aavSegments: [y[0]] }; };
  const rows = keys.map(contract), counted = (t) => rows.filter((r) => r.franchiseId === t).reduce((n, r) => n + (r.rosterStatus === 'TAXI_SQUAD' ? 0 : r.rosterStatus === 'INJURED_RESERVE' ? r.currentSalary / 2 : r.currentSalary), 0);
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(now));
  return { season: 2026, snapshotDate: day, sourceCommitUtc: now, throughWeek: 11, rows: [A, B, C].map((franchiseId) => ({ franchiseId })), contracts: { rows, unread: [], summaries: [A, B, C].map((t) => ({ franchiseId: t, capSetting: CAP, reportedSalary: used[t] ?? counted(t) })) },
    rosters: { week: 12, rows: keys.map((id, i) => ({ playerId: rows[i].playerId, franchiseId: deals[id][0], rosterStatus: deals[id][3], name: `Player ${id}`, position: deals[id][1] })) }, transactions: { rows: moves, players: [] },
    playerScores: { throughWeek: 11, rows: [], lineups: [] },
    draft: { history: [], inventory: [A, B, C].flatMap((o) => [2027, 2028].flatMap((year) => [1, 2, 3, 4, 5, 6].map((round) => ({ year, round, originalFranchiseId: o, holderFranchiseId: o })))) },
    calendar: { rows: [{ season: 2026, key: 'contractDeadline', basis: 'set', start: '2026-09-06' }, { season: 2026, key: 'freeAgentAuction', basis: 'set', start: '2026-07-25', end: '2026-08-04' }, { season: 2026, key: 'tradeDeadline', basis: 'set', start: '2026-11-25', time: '20:00' }, ...(finals ? [{ season: 2026, key: 'finals', basis: 'set', start: finals }] : []), { season: 2027, key: 'tagDeadline', basis: 'rule', start: '2027-05-27' }] } };
}
const send = (d, from, to, ...ids) => ids.reduce((x, id) => put(x, from, 'players', num(id), to), d);
const two = (s = {}) => send(send(newDraft([A, B]), A, B, ...(s.mine ?? ['a1'])), B, A, ...(s.theirs ?? ['b2']));
const words = (s, d, o = {}) => checks(s, d, { me: A, name: (t) => `Team ${t}`, player: (id) => `Player ${IDS[id - 1000] ?? id}`, ...o });
/** The other answer to the open question (trade_season.js). */
const NEXT = { ...AFTER_SEASON, counts: 'next' };
const states = (list, id) => list.filter((c) => c.id === id).map((c) => c.state);

test('traded salary: half of what goes, taxi left out, whole thousands rounded down, and only the players going to that team', () => {
  const s = league();
  assert.equal(salaryLimit(s, [num('a1')]), 10 * K, 'half of 21 is 10.5, so 10'); assert.equal(salaryLimit(s, [num('a1'), num('a4')]), 10 * K, 'a taxi salary adds nothing');
  assert.equal(salaryLimit(s, [num('a4')]), 0); assert.equal(salaryLimit(s, [num('a1'), num('a3')]), 15 * K, 'injured reserve counts in full: half of 31'); assert.equal(salaryLimit(s, ['9999']), null, 'not on file is not $0');
  let d = putSalary(two(), A, B, 10 * K); assert.deepEqual(states(words(s, d), 'salary'), ['ok']);
  d = putSalary(d, A, B, 11 * K); assert.match(firstProblem(words(s, d)).text, /most traded salary you can send is \$10,000/);
  // three teams: 21 goes to B and 17 to C, so C can be sent 8 (half of 17), not 19 (half of 38)
  d = put(send(send(send(newDraft([A, B, C]), A, B, 'a1'), A, C, 'a2'), B, A, 'b2'), C, 'players', num('c1'), A);
  assert.deepEqual(states(words(s, putSalary(d, A, C, 8 * K)), 'salary'), ['ok']); assert.match(firstProblem(words(s, putSalary(d, A, C, 9 * K))).text, /you can send to Team 0003 is \$8,000/);
  assert.match(firstProblem(words(s, putSalary(two(), A, B, 1500))).text, /whole thousands/);
});
test('the cap at accept: exactly at the limit asks nothing, a dollar over is that team’s to accept, for every team in it', () => {
  // A gets 9 and sends 21: 12 more room. B gets 21 and sends 9: 12 less.
  const at0 = league({ used: { [B]: CAP - 12 * K } }), e = effects(at0, two());
  assert.equal(e[B].years[0].roomAfter, 0); assert.equal(e[B].over, null); assert.deepEqual(states(words(at0, two()), 'cap'), ['ok', 'ok']);
  const over = league({ used: { [B]: CAP - 12 * K + 1 } }), f = effects(over, two());
  assert.deepEqual(f[B].over, { amount: 1, applies: true }); const cap = words(over, two()).filter((c) => c.id === 'cap'); assert.deepEqual(cap.map((c) => c.state), ['ok', 'warn']); assert.equal(firstProblem(cap), null, 'over the cap never blocks (ruling of September 28, 2026)'); assert.match(cap[1].text, /Team 0002 is over the 2026 cap by \$1\./);
  // salary sent stays on the sender's cap: 5 from A to B
  const g = effects(at0, putSalary(two(), A, B, 5 * K)); assert.equal(g[B].years[0].roomAfter, 5 * K); assert.equal(g[A].years[0].roomAfter - g[A].years[0].roomBefore, 7 * K);
});
test('injured reserve frees half and arrives whole; a taxi player frees nothing and arrives whole and active', () => {
  const s = league(), room = (t) => capRoom({ snapshot: s, franchiseId: t }).room;
  const ir = effects(s, two({ mine: ['a3'] })); assert.equal(ir[A].years[0].roomAfter, room(A) + 5 * K - 9 * K); assert.equal(ir[B].years[0].roomAfter, room(B) + 9 * K - 10 * K);
  const taxi = effects(s, two({ mine: ['a4'] })); assert.equal(taxi[A].years[0].roomAfter, room(A) - 9 * K); assert.equal(taxi[B].years[0].roomAfter, room(B) + 9 * K - 8 * K); assert.deepEqual(taxi[B].roster, { before: 4, after: 4 });
});
test('an extension in a trade is the one the team could make alone: same window, same price, same refusals', () => {
  const s = league(), own = extensionOf(s, A, num('a2')), alone = extensionPrice(officeTeam(s, A).rows.find((r) => r.id === num('a2')), 1, 2026);
  // §C4: a $17K back extended one year is $27K, $44K in all, 75% guaranteed. Receivers use the same raise.
  assert.deepEqual([own.options[0].next, own.options[0].total, own.options[0].guaranteed], [27 * K, 44 * K, 33 * K]); assert.equal(own.options[0].next, alone.next);
  const theirs = extensionOf(s, B, num('b1')).options[1]; assert.deepEqual([theirs.schedule, theirs.total], [[30 * K, 50 * K, 50 * K], 130 * K], 'two years on $30K');
  for (const [team, id, why] of [[A, 'a5', /tagged/], [A, 'a1', /last contract year/], [B, 'b4', /window is closed/], [C, 'c2', /new auction win/]]) { const e = extensionOf(s, team, num(id)); assert.equal(e.ok, false, id); assert.match(e.why, why); }
  assert.ok(extensionOf(s, B, num('b3')).ok, 'a rookie in the last year, before the rookie deadline');
  // 28 days after the trade the window is closed, alone and here
  const late = league({ now: '2026-12-09T15:00:00Z' }); assert.equal(extensionOf(late, A, num('a2')).ok, false); assert.ok(!officeTeam(late, A).rows.find((r) => r.id === num('a2')).actions.some((a) => a.key === 'extend'));
  assert.equal(extensionOf(league({ now: '2026-12-08T14:59:00Z' }), A, num('a2')).ok, true, 'the last minute of the 28 days');
});
test('an extension in a trade: this season’s salary stays, the added years land on the team that gets the player, and the league turns a bad one down', () => {
  const s = league(), d = putExtension(two({ mine: ['a2'] }), num('a2'), 2), e = effects(s, d);
  assert.deepEqual(e[B].years.map((y) => y.received), [17 * K, 37 * K, 37 * K]); assert.deepEqual(e[A].years.map((y) => y.sent), [17 * K, 0, 0]);
  assert.equal(effects(s, two({ mine: ['a2'] }))[B].years[0].roomAfter, e[B].years[0].roomAfter);
  assert.match(firstProblem(words(s, putExtension(two(), num('a1'), 1))).text, /last contract year/); assert.equal(firstProblem(words(s, d)), null); assert.deepEqual(states(words(s, d), 'extension'), ['unknown'], 'worked out here, not yet confirmed by the league');
  assert.deepEqual(take(d, A, 'players', num('a2')).ext, {}, 'an extension leaves with the player');
});
test('contract limits: a level extension never counts as loaded, two added years make a three-year contract, a rookie deal doesn’t count until then', () => {
  const uneven = (t, n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`${t}9${i}`, [t, 'WR', 'Vet-FAA-FL', 'ROSTER', [12, 8], 2]])), threes = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`77${i}`, [B, 'WR', 'Vet-FAA', 'ROSTER', [2, 2, 2]]]));
  const s = league({ more: uneven(B, 5) }), one = { ...uneven(A, 1), ...uneven(B, 5) }, t = league({ more: one }), get = put(two({ mine: [] }), A, 'players', `${A}90`, B);
  assert.equal(effects(s, two())[B].limits.after.loaded, 5); assert.deepEqual(states(words(s, two()), 'loaded'), ['ok', 'ok'], 'five is allowed, and it is said');
  const six = words(t, get).filter((c) => c.id === 'loaded'); assert.deepEqual(six.map((c) => c.state), ['ok', 'stop'], 'the league turns it down, so the page does too'); assert.equal(firstProblem(words(t, get))?.id, 'loaded'); assert.match(six[1].text, /6 loaded contracts\. The most allowed is 5\./);
  // B holds b2 and five more three-year deals: six. b2 leaves and an extended player arrives: six. Keep b2 and it is seven.
  const u = league({ more: threes(5) }), swap = putExtension(two({ mine: ['a2'] }), num('a2'), 2); assert.equal(effects(u, swap)[B].limits.after.three, 6); assert.deepEqual(states(words(u, swap), 'three'), []);
  const seven = putExtension(two({ mine: ['a2'], theirs: ['b4'] }), num('a2'), 2); assert.equal(effects(u, seven)[B].limits.after.three, 7); assert.match(words(u, seven).find((c) => c.id === 'three').text, /7 three-year contracts\. The most allowed is 6\. There would be 24 hours/);
  const rook = league({ more: { 880: [A, 'RB', 'Rookie-Draft', 'ROSTER', [6, 6, 6]] } }); assert.equal(effects(rook, put(two({ mine: [] }), A, 'players', '880', B))[B].limits.after.three, 0);
});
test('three teams: each sends something, each gets something, and nothing moves that nobody chose', () => {
  const s = league(); let d = send(send(newDraft([A, B, C]), A, B, 'a1'), B, C, 'b2'); assert.match(firstProblem(words(s, d)).text, /Add a player or a pick Team 0003 sends/);
  d = send(d, C, A, 'c1'); assert.equal(firstProblem(words(s, d)), null); assert.deepEqual(legs(d).map((l) => [l.from, l.to, l.players]), [[A, B, [num('a1')]], [B, C, [num('b2')]], [C, A, [num('c1')]]]);
  const e = effects(s, d), diff = (t) => e[t].years[0].roomAfter - e[t].years[0].roomBefore; assert.deepEqual([diff(A), diff(B), diff(C)], [6 * K, -12 * K, 6 * K]); assert.equal(diff(A) + diff(B) + diff(C), 0);
  assert.match(firstProblem(words(s, send(send(send(newDraft([A, B, C]), A, B, 'a1'), B, A, 'b2'), C, A, 'c1'))).text, /Nothing goes to Team 0003 yet/);
  const back = withTeams(d, [A, B]); assert.deepEqual(back.teams, [A, B]); assert.deepEqual(Object.keys(back.gives[B].players), [num('b2')], 'what B sends stays, and goes to the only other team'); assert.equal(giverOf(back, num('c1')), null); assert.ok(isEmpty(newDraft([A, B])));
});
test('picks: next season’s only, never round 6, and only one that team holds', () => {
  const s = league(), held = (t) => s.draft.inventory.filter((p) => p.holderFranchiseId === t).map((p) => `f${p.year}-${p.round}-${p.originalFranchiseId}`), say = (ref) => firstProblem(words(s, put(two(), A, 'picks', ref, B), { held }))?.text;
  assert.equal(say(`f2027-2-${A}`), undefined); assert.match(say(`f2027-6-${A}`), /Round 6/); assert.match(say(`f2028-1-${A}`), /one season ahead/); assert.match(say(`f2027-2-${C}`), /doesn’t hold/);
});
test('when: open to the minute of the deadline, closed through championship week, open after it, and unknown when the date isn’t here', () => {
  const state = (iso) => tradeWindow(league({ now: iso })).state;
  assert.equal(state('2026-11-26T00:59:00Z'), 'open', '7:59 PM Eastern on November 25'); assert.equal(state('2026-11-26T01:00:00Z'), 'closed', '8:00 PM'); assert.equal(state('2027-01-04T23:00:00Z'), 'closed', 'Monday of championship week'); assert.equal(state('2027-01-05T17:00:00Z'), 'offseason');
  const s = league(); s.calendar.rows = []; assert.equal(tradeWindow(s).state, 'unknown'); assert.equal(tradeWindow(league({ now: '2026-12-24T15:00:00Z', finals: null })).state, 'closed');
  const closed = words(league({ now: '2026-12-24T15:00:00Z' }), two()).find((c) => c.id === 'window'); assert.equal(closed.state, 'wait'); assert.match(closed.text, /closed Wednesday, November 25, 8:00 PM ET.*Monday, January 4/);
});
test('after the season: whether an expiring veteran can go isn’t confirmed, so it is a warning the league’s answer decides; an expiring rookie can go until the deadline, and traded salary moves with the trade', () => {
  const s = league({ now: '2027-01-10T15:00:00Z' }); const vet = words(s, two({ mine: ['a2'] })), said = vet.find((c) => c.id === 'contract'); assert.equal(firstProblem(vet), null); assert.equal(said.state, 'warn'); assert.match(said.text, /ends this season\. The league hasn’t confirmed whether the player can be traded after it\.$/); assert.doesNotMatch(said.text, /can’t be traded/);
  const rook = words(s, two({ theirs: ['b3'] })); assert.equal(firstProblem(rook), null); assert.match(rook.find((c) => c.id === 'contract').text, /through Thursday, May 27/);
  const paid = putSalary(two(), A, B, 5 * K); assert.deepEqual(states(words(s, paid), 'salaryDate'), [], 'the live league doesn’t hold it back'); assert.deepEqual(states(words(s, paid, { rules: NEXT }), 'salaryDate'), ['wait'], 'it would wait if the trade counted next season'); assert.deepEqual(states(words(s, put(two(), A, 'picks', `f2028-1-${A}`, B)), 'pick'), ['wait']);
});
// The Front Office plan starts next season, so its limit on traded salary is Market's only when a trade counts next season.
test('Front Office and Market give a trade the same words for a plan and the same room next season, and the same limit when a trade counts there', () => {
  const s = league({ now: '2026-12-24T15:00:00Z', more: { 990: [A, 'WR', 'Vet-FAA-BL', 'ROSTER', [10, 30], 2] } }), d = put(send(newDraft([A, B]), B, A, 'b2'), A, 'players', '990', B);
  const plan = (cs) => { const P = make({ ...plannerInputs(s, { franchiseId: A }), afterSeason: NEXT }); return P.evaluate({ moves: [{ ...toPlan(d), cs }] }).items[0]; };
  // next season's $30,000: the most is $15,000 in both places
  assert.equal(salaryLimit(s, ['990'], tradeWindow(s, undefined, NEXT).money), 15 * K); assert.equal(plan(15 * K).ok, true, plan(15 * K).why); assert.equal(plan(16 * K).ok, false);
  assert.deepEqual(toPlan(fromPlan(A, toPlan(d))), toPlan(d)); assert.equal(toPlan(withTeams(d, [A, B, C])), null); const next = effects(s, d)[A].years[1]; assert.equal(next.roomAfter - next.roomBefore, 21 * K); assert.equal(plan(0).d[1], 21 * K, 'the plan moves the same room');
});

// Until a ruling says otherwise a trade counts as the live league counts it: players and traded salary in the same season, this one, until contracts roll over. The other
// answer (all of it next season) is one word in trade_season.js. Either way it is one season (DR-CAP-ROOM-MEASURES-01): never both and never neither.
test('traded salary belongs to one season, the same one the players count in: this season as the league does it today, or the next one', () => {
  const shift = (now, cash, rules) => { const s = league({ now }), at = tradeWindow(s, undefined, rules), plain = effects(s, two(), at), paid = effects(s, putSalary(two(), A, B, cash), at); return Object.fromEntries([A, B].map((t) => [t, paid[t].years.map((y, k) => (y.roomAfter === null ? null : y.roomAfter - plain[t].years[k].roomAfter))])); };
  // A sends $10,000: A's room falls by it and B's rises by it, in the season the trade belongs to. No limit is set for the third season, so its room stays unknown.
  assert.deepEqual(shift('2026-11-20T15:00:00Z', 10 * K), { [A]: [-10 * K, 0, null], [B]: [10 * K, 0, null] }, 'in season');
  for (const now of ['2026-12-30T15:00:00Z', '2027-01-10T15:00:00Z']) { assert.deepEqual(shift(now, 10 * K), { [A]: [-10 * K, 0, null], [B]: [10 * K, 0, null] }, now); assert.deepEqual(shift(now, 10 * K, NEXT), { [A]: [0, -10 * K, null], [B]: [0, 10 * K, null] }, `${now}, counted next season`); }
  // An amount that isn't a number leaves the season it belongs to unknown. It is never counted as $0.
  const s = league({ now: '2027-01-10T15:00:00Z' }), odd = effects(s, putSalary(two(), A, B, NaN), tradeWindow(s))[A]; assert.equal(odd.years[0].roomAfter, null); assert.match(odd.why, /Enter the traded salary/);
});
test('counted next season, traded salary moves the same room in Market and in the Front Office plan', () => {
  const s = league({ now: '2027-01-10T15:00:00Z' }), d = putSalary(two(), A, B, 10 * K), e = effects(s, d, tradeWindow(s, undefined, NEXT))[A].years[1], P = make({ ...plannerInputs(s, { franchiseId: A }), afterSeason: NEXT });
  // A sends a $21,000 salary for a $9,000 one and pays $10,000 of it: $2,000 more room in 2027
  assert.equal(e.roomAfter - e.roomBefore, 2 * K); assert.equal(P.evaluate({ moves: [toPlan(d)] }).items[0].d[1], 2 * K);
});
// Ruling DR-TRADE-DEADLINE-THANKSGIVING-01: trading closes at a kickoff, and "fail closed until the official NFL schedule establishes" it.
test('a trade deadline with a day but no kickoff time is closed from the start of that day, and says why', () => {
  const timeless = (now) => { const s = league({ now }); delete s.calendar.rows.find((r) => r.key === 'tradeDeadline').time; return s; }, state = (iso) => tradeWindow(timeless(iso)).state;
  assert.equal(state('2026-11-25T04:59:00Z'), 'open', '11:59 PM Eastern the night before'); assert.equal(state('2026-11-25T05:00:00Z'), 'closed', 'midnight'); assert.equal(state('2026-11-26T00:59:00Z'), 'closed', 'still inside the old 11:59 PM guess');
  const say = (iso) => words(timeless(iso), two()).find((c) => c.id === 'window'); assert.equal(say('2026-11-25T17:00:00Z').state, 'wait'); assert.match(say('2026-11-25T17:00:00Z').text, /time isn’t known/); assert.match(say('2026-11-20T17:00:00Z').text, /time isn’t known/);
});

// Ruling of September 28, 2026 (worker/src/trade_cap_ack.js): an overage "should be displayed and explicitly acknowledged, but should not itself block the trade". It is newer than the
// hard stop in §A6 (September 25). DR-CAP-OFFSEASON-02 turns the cap off from the end of the fantasy season until the Free Agent Auction.
const overTrade = () => send(send(newDraft([A, B]), A, B, 'a4'), B, A, 'b3'), capOf = (now, { team = A, unread = false, finals = true } = {}) => { const s = league({ now, used: { [A]: 299 * K, [B]: 200 * K } }); if (unread) s.contracts.summaries = []; if (!finals) s.calendar.rows = s.calendar.rows.filter((r) => r.key !== 'finals');
  const list = words(s, overTrade()); return { c: list.find((x) => x.id === 'cap' && x.team === team), blocks: firstProblem(list.filter((x) => x.id === 'cap')) !== null }; };
test('over the cap while it applies: the exact amount, accepted by that team, and never a block', () => {
  for (const now of ['2026-11-20T15:00:00Z', '2026-12-30T15:00:00Z']) { const { c, blocks } = capOf(now); assert.deepEqual([c.state, blocks], ['warn', false], now); assert.match(c.text, /^You are over the 2026 cap by \$[\d,]+\. You accept this exact amount/); assert.doesNotMatch(c.text, /can’t go through/); }
  // a team that isn't the owner's accepts for itself
  const s = league({ used: { [B]: 299 * K } }), d = send(send(newDraft([A, B]), A, B, 'a1'), B, A, 'b2'), other = words(s, d).find((c) => c.id === 'cap' && c.team === B); assert.equal(other.state, 'warn'); assert.match(other.text, /^Team 0002 is over the 2026 cap by \$11,000\. That team accepts this exact amount for itself\.$/);
});
test('over the cap while it is off: the figure is information, the cap doesn’t apply, and nobody is asked to accept', () => {
  const { c, blocks } = capOf('2027-01-10T15:00:00Z'); assert.deepEqual([c.state, blocks], ['info', false]); assert.match(c.text, /over the 2026 cap by \$[\d,]+\. The cap doesn’t apply now, so this is information only\.$/); assert.doesNotMatch(c.text, /accept/);
});
test('over the cap when the dates can’t say: treated as on, and said', () => { const { c, blocks } = capOf('2026-12-30T15:00:00Z', { finals: false }); assert.deepEqual([c.state, blocks], ['warn', false]); assert.match(c.text, /can’t be confirmed, so it’s treated as on/); assert.match(c.text, /You accept/); });
test('a cap room nobody can read: refused while the cap applies or nobody can say; while it is off that is said and the league decides', () => {
  for (const [now, more] of [['2026-11-20T15:00:00Z', {}], ['2026-12-30T15:00:00Z', { finals: false }]]) { const { c, blocks } = capOf(now, { unread: true, ...more }); assert.deepEqual([c.state, blocks], ['unknown', true], now); assert.match(c.text, /can’t go through until it is/); }
  const { c, blocks } = capOf('2027-01-10T15:00:00Z', { unread: true }); assert.deepEqual([c.state, blocks], ['unknown', false]); assert.match(c.text, /couldn’t be read\. The cap doesn’t apply now, so the league’s own answer decides/); assert.doesNotMatch(c.text, /can’t go through/);
});
test('an acceptance is for one amount and one set of terms: the order things were added in doesn’t matter, and any change asks again', () => {
  const d = send(send(newDraft([A, B]), A, B, 'a1', 'a3'), B, A, 'b2'), same = send(send(newDraft([A, B]), B, A, 'b2'), A, B, 'a3', 'a1'), key = overKey(d, { amount: 5 * K }); assert.equal(overKey(same, { amount: 5 * K }), key);
  for (const other of [overKey(d, { amount: 6 * K }), overKey(putSalary(d, A, B, 1 * K), { amount: 5 * K }), overKey(take(d, A, 'players', num('a3')), { amount: 5 * K }), overKey(put(d, B, 'picks', 'f2027-2-0002', A), { amount: 5 * K }), overKey(putExtension(d, num('a1'), 1), { amount: 5 * K })]) assert.notEqual(other, key);
  assert.deepEqual([true, null, false].map((applies) => mustAccept({ amount: 1, applies })), [true, true, false]); assert.equal(mustAccept(null), false);
});
test('the season a trade counts in is the one setting, and an answer nobody defined is an error', () => { assert.deepEqual(Object.keys(AFTER_SEASON), ['counts']); assert.throws(() => afterSeason({ counts: 'maybe' }), /counts/); assert.throws(() => afterSeason({}), /counts/); });

// When the cap applies: to the end of the fantasy season (DR-CAP-OFFSEASON-02), and again from the Free Agent Auction. From its start or from its end isn't settled, so in between
// the page says neither. The one setting is CAP_DATES in src/data/trade_season.js.
const NOON = { season: 2027, key: 'freeAgentAuction', basis: 'set', start: '2027-07-31', time: '12:00' }, dated = (...rows) => { const s = league(); s.calendar.rows.push(...rows); return s; };
/** The minute before and the minute of each boundary, Eastern. */
const EDGES = { auctionStart: ['2026-07-25T03:59:00Z', '2026-07-25T04:00:00Z'], auctionEnd: ['2026-08-05T03:59:00Z', '2026-08-05T04:00:00Z'], seasonEnd: ['2027-01-05T04:59:00Z', '2027-01-05T05:00:00Z'], nextStart: ['2027-07-31T15:59:00Z', '2027-07-31T16:00:00Z'], nextEnd: ['2027-08-11T03:59:00Z', '2027-08-11T04:00:00Z'] };
test('when the cap applies, the minute before and after each boundary, for each answer to the open question', () => {
  const s = dated({ ...NOON, end: '2027-08-10' }), at = (edge, returns) => EDGES[edge].map((t) => capNow(s, Date.parse(t), { ...CAP_DATES, returns }));
  assert.equal(CAP_DATES.returns, 'unsettled', 'nobody has answered it yet');
  const want = { unsettled: [[false, 'may'], ['may', true], [true, false], [false, 'may'], ['may', true]], start: [[false, true], [true, true], [true, false], [false, true], [true, true]], end: [[false, false], [false, true], [true, false], [false, false], [false, true]] };
  for (const [returns, list] of Object.entries(want)) assert.deepEqual(Object.keys(EDGES).map((e) => at(e, returns)), list, returns);
  assert.throws(() => capNow(s, Date.parse('2026-11-20T15:00:00Z'), { ...CAP_DATES, returns: 'maybe' }), /returns/);
});
test('an auction with no end date is over once the contract deadline has passed or a week is finished; with neither, nobody can say', () => {
  const at = (s, t) => capApplies(s, 2027, Date.parse(t)), deadline = { season: 2027, key: 'contractDeadline', basis: 'set', start: '2027-09-05', time: null };
  assert.deepEqual(['2027-09-06T03:59:00Z', '2027-09-06T04:00:00Z'].map((t) => at(dated(NOON, deadline), t)), ['may', true]); assert.equal(at(dated(NOON), '2027-08-20T15:00:00Z'), null); assert.equal(at(dated(), '2027-08-20T15:00:00Z'), null, 'no date for the auction'); assert.equal(at(dated(), '2027-05-31T15:00:00Z'), false);
  const s = league(); s.calendar.rows = s.calendar.rows.map((r) => (r.key === 'freeAgentAuction' ? { ...r, end: null } : r)).filter((r) => r.key !== 'contractDeadline'); assert.equal(capNow(s, Date.parse('2026-11-20T15:00:00Z')), true, 'week 11 is finished'); s.throughWeek = 0; assert.equal(capNow(s, Date.parse('2026-11-20T15:00:00Z')), null);
});
test('over the cap during the auction: the page says it may apply, never that it does or doesn’t, and still asks', () => {
  const say = (t, more) => { const s = league({ used: { [A]: 299 * K, [B]: 200 * K } }); s.throughWeek = 0; if (more?.unread) s.contracts.summaries = []; const now = Date.parse(t); return words(s, overTrade(), { now }).find((c) => c.id === 'cap' && c.team === A); };
  assert.deepEqual([...EDGES.auctionStart, ...EDGES.auctionEnd, ...EDGES.seasonEnd].map((t) => { const c = say(t); return [c.state, /may apply/.test(c.text), /doesn’t apply/.test(c.text), /You accept/.test(c.text)]; }), [['info', false, true, false], ['warn', true, false, true], ['warn', true, false, true], ['warn', false, false, true], ['warn', false, false, true], ['info', false, true, false]]);
  assert.match(say(EDGES.auctionStart[1]).text, /^You are over the 2026 cap by \$[\d,]+\. The cap may apply during the Free Agent Auction\. You accept this exact amount before you send or accept it\.$/); assert.equal(firstProblem([say(EDGES.auctionStart[1])]), null, 'never a block'); assert.equal(firstProblem([say(EDGES.auctionStart[1], { unread: true })])?.id, 'cap', 'a cap nobody can read still refuses');
});

// Five loaded contracts at most (§C2). A contract nobody can read counts as loaded, because the league won't let a trade through on a guess.
const LOADED = (t, n, pay = [12, 8], term = 2) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`${t}9${i}`, [t, 'WR', 'Vet-FAA-FL', 'ROSTER', pay, term]]));
/** MFL's blank contracts: on the roster and in contracts.unread, with nothing in contracts.rows. apart: only on the roster, in neither list. */
const blankOut = (s, ids, apart = false) => { const gone = s.contracts.rows.filter((r) => ids.includes(r.playerId)); s.contracts.rows = s.contracts.rows.filter((r) => !gone.includes(r)); if (!apart) s.contracts.unread = gone.map(({ playerId, franchiseId, rosterStatus }) => ({ playerId, franchiseId, rosterStatus })); return s; };
const loadedOf = (s, d, t = B) => { const list = words(s, d), c = list.find((x) => x.id === 'loaded' && x.team === t); return { c, stops: firstProblem(list.filter((x) => x.id === 'loaded')) !== null, first: firstProblem(list) }; };
test('loaded contracts: a blank one counts as loaded, on the roster or in the trade; only the blanks past five can’t be confirmed, so Review stops and names them', () => {
  for (const now of ['2026-11-20T15:00:00Z', '2027-01-10T15:00:00Z']) for (const apart of [false, true]) {
    // four loaded and one blank on B's roster, and a loaded contract arrives
    const stay = blankOut(league({ now, more: { ...LOADED(A, 1), ...LOADED(B, 4) } }), [num('b4')], apart), d = put(two({ mine: [] }), A, 'players', `${A}90`, B), one = loadedOf(stay, d);
    assert.deepEqual([one.c.state, one.stops], ['unknown', true], now); assert.match(one.c.text, /^Team 0002 would have at most 6 loaded contracts\. The most allowed is 5\. That can’t be confirmed: Player b4 has a contract nobody can read here\./); assert.ok(one.first);
    // five loaded on B, and a blank player arrives
    const comes = blankOut(league({ now, more: LOADED(B, 5) }), [num('a1')], apart), two1 = loadedOf(comes, two()); assert.deepEqual([two1.c.state, two1.stops], ['unknown', true], now); assert.match(two1.c.text, /at most 6 loaded contracts.*Player a1 has a contract nobody can read/); assert.ok(two1.first);
    // the same blank fits when there is room for it, and the count says it is the most
    const fits = blankOut(league({ now, more: LOADED(B, 4) }), [num('a1')], apart), ok = loadedOf(fits, two()); assert.deepEqual([ok.c.state, ok.stops], ['ok', false]); assert.match(ok.c.text, /at most 5 loaded contracts/); assert.match(loadedOf(fits, two(), A).c.text, /^You would have 0 loaded contracts/, 'he left, so he counts there no more');
  }
  const more = blankOut(league({ more: LOADED(B, 4) }), [num('a1'), num('b4')]), both = loadedOf(more, two()).c; assert.match(both.text, /at most 6.*Player a1 and Player b4 have contracts nobody can read here\. The trade can’t go through until MFL has them\./);
  const past = blankOut(league({ more: { ...LOADED(A, 1), ...LOADED(B, 5) } }), [num('b4')]), six = loadedOf(past, put(two({ mine: [] }), A, 'players', `${A}90`, B)).c; assert.equal(six.state, 'stop', 'six that can be read is a plain no'); assert.match(six.text, /6 loaded contracts/);
});
test('loaded contracts after the season: every contract on the roster counts, one in its last year and one on the taxi squad too, as the league counts them', () => {
  for (const now of ['2026-11-20T15:00:00Z', '2027-01-10T15:00:00Z']) {
    const last = { ...LOADED(A, 1), ...LOADED(B, 4), [`${B}99`]: [B, 'WR', 'Vet-FAA-FL', 'TAXI_SQUAD', [8], 2, 20 * K] }, s = league({ now, more: last }), d = put(two({ mine: [] }), A, 'players', `${A}90`, B);
    assert.equal(effects(s, d, { ...tradeWindow(s) })[B].limits.before.loaded, 5, now); assert.equal(loadedOf(s, d).c.state, 'stop', now);
  }
});
test('one answer for the cap’s season: the page, the send and the date rules agree to the minute the next auction opens', () => {
  const s = dated({ ...NOON, end: '2027-08-10' }); assert.deepEqual(EDGES.nextStart.map((t) => capYear(s, {}, Date.parse(t))), [2026, 2027]); assert.deepEqual(EDGES.nextStart.map((t) => effects(s, overTrade(), { now: Date.parse(t) })[A].cap.year), [2026, 2027]); assert.equal(capYear(s, { money: 1 }, Date.parse('2026-12-30T15:00:00Z')), 2027, 'a trade that waits for next season is held to its cap');
});
