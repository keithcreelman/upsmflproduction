// Game Day's lineup rules, checked against answers found by trying every lineup (tests/lib/lineup_brute.mjs) and against the league's rules written out by hand.
// Made-up teams only. No request leaves this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/live/lineup_rules.js';
import { bestLineup } from '../src/components/game_day/best_lineup.js';
import { SLOTS } from '../src/components/game_day/lineup_live.js';
import installFormat from '../src/live/phone/format.js';
import installRoster from '../src/live/phone/roster.js';
import installPlanner from '../src/live/phone/planner.js';
import { B4, SPOT, seatable, bruteBest, madeUp, randomLineup, rng, GAMES, NOW, WEEK } from './lib/lineup_brute.mjs';

const EARLY = NOW - 3 * 864e5;   // three days before the games: everyone's notice deadline is still ahead
const ids = (slots) => Object.values(slots).filter(Boolean), box = { UPS2027: {} }; for (const f of [installFormat, installRoster, installPlanner]) f(box);
const P = box.UPS2027.planner, RISKY = ['Out', 'IR'], round = (v) => Math.round(v * 10) / 10;
/** A plain team: enough of everyone, all games open. set: changes by id. */
const SQUAD = [['QB', 3], ['RB', 5], ['WR', 5], ['TE', 3], ['PK', 2], ['PN', 1], ['DL', 4], ['LB', 4], ['DB', 4]];
function team(set = {}) { let n = 100; return SQUAD.flatMap(([pos, k]) => Array.from({ length: k }, () => { const id = String(++n); return { id, name: `Made ${id}`, pos, status: 'active', nflTeam: 'OPN', bye: 7, ...set[id] }; })); }
// 101-103 QB, 104-108 RB, 109-113 WR, 114-116 TE, 117-118 PK, 119 PN, 120-123 DL, 124-127 LB, 128-131 DB
const FULL = ['101', '104', '105', '109', '110', '114', '106', '111', '102', '117', '119', '120', '121', '124', '125', '128', '129', '122'];
const lineup = (over = {}) => ({ ...Object.fromEntries(FULL.map((id, i) => [SPOT(i), id])), ...over });
const ctx = (over = {}) => ({ players: team(over.set), games: GAMES, week: WEEK, now: NOW, submitted: FULL, projected: () => 10, injury: () => null, ...over });
const codes = (list) => list.map((x) => x.code).sort();

/** The rules of a legal lineup, checked the long way: right spot, once, active, no bye, nobody added or dropped after his game started. */
function reallyLegal(slots, w) {
  const byId = new Map(w.players.map((p) => [p.id, p])), on = ids(slots), started = (p) => ['STA', 'FIN', 'PAS'].includes(p.nflTeam) && p.bye !== WEEK;
  if (new Set(on).size !== on.length) return false;
  for (const [k, id] of Object.entries(slots)) if (id) { const p = byId.get(id); if (!p || p.status !== 'active' || p.bye === WEEK || !B4[Number(k.slice(1))].includes(p.pos) || (started(p) && !w.ctx.submitted.includes(id))) return false; }
  return w.ctx.submitted.every((id) => on.includes(id) || !byId.has(id) || byId.get(id).status !== 'active' || !started(byId.get(id)));
}

test('the spots are the league’s 18, in the order the lineup page shows them, and each season has the rules it was played with', () => {
  assert.deepEqual(L.CURRENT_RULES.slots.map((s) => s.allowed), B4); assert.deepEqual(L.CURRENT_RULES.slots.map((s) => s.key), SLOTS.map((s) => s.key)); assert.deepEqual(L.CURRENT_RULES.slots.map((s) => s.slot), SLOTS.map((s) => s.slot));
  // starters, defenders, most QBs, RB range: from the league's settings and recorded lineups of each season
  for (const [season, count, idp, qb, rb] of [[2010, 9, 0, 1, '2,3'], [2011, 14, 5, 1, '1,3'], [2014, 14, 5, 1, '1,3'], [2015, 15, 5, 1, '2,4'], [2017, 15, 5, 1, '2,4'], [2018, 17, 7, 1, '2,4'], [2021, 17, 7, 1, '2,4'], [2022, 18, 7, 2, '2,5'], [2026, 18, 7, 2, '2,5']]) {
    const r = L.rulesFor(season); assert.deepEqual([r.slots.length, r.slots.filter((s) => s.allowed.some((p) => ['DL', 'LB', 'DB'].includes(p))).length, r.ranges.QB[1], r.ranges.RB.join()], [count, idp, qb, rb], String(season));
    // every mix of positions: allowed by the counting rule exactly when each starter can be given a spot
    const spots = r.slots.map((s) => s.allowed), go = (left, mix) => { if (!left.length) { assert.equal(L.positionsFit(mix, r), seatable(mix, spots), `${season} ${mix}`); return; } for (let n = 0; n <= r.ranges[left[0]][1] + 1; n++) go(left.slice(1), [...mix, ...Array(n).fill(left[0])]); };
    go(['QB', 'RB', 'WR', 'TE'], []); if (idp) go(['DL', 'LB', 'DB'], []);
  }
  for (const season of [2009, 2027, undefined]) assert.equal(L.rulesFor(season).ok, false);
  const mfl = { count: '18', idp_starters: '7', position: [['QB', '1-2'], ['RB', '2-5'], ['WR', '2-5'], ['TE', '1-4'], ['PK', '1'], ['PN', '1'], ['DT+DE', '2-3'], ['LB', '2-3'], ['CB+S', '2-3']].map(([name, limit]) => ({ name, limit })) };
  assert.deepEqual(L.rulesFromSettings(mfl, 2027).slots, L.CURRENT_RULES.slots);
  for (const bad of [null, {}, { ...mfl, count: '19' }, { ...mfl, position: mfl.position.slice(1) }, { ...mfl, position: mfl.position.map((p) => (p.name === 'RB' ? { ...p, limit: '2-4' } : p)) }]) assert.equal(L.rulesFromSettings(bad).ok, false);
});

test('checking a lineup names the slot, the player and the reason', () => {
  const ok = L.checkLineup(lineup(), ctx()); assert.deepEqual([ok.state, ok.filled, ok.total, ok.without], ['legal', 18, 180, 0]);
  const one = (slots, over, code, slot, playerId) => { const r = L.checkLineup(slots, ctx(over)); assert.equal(r.state, 'illegal', code); const p = r.problems.find((x) => x.code === code); assert.ok(p, `${code}: ${codes(r.problems)}`); assert.deepEqual([p.slot, p.playerId], [slot, playerId]); assert.ok(p.text.length > 10); return r; };
  one(lineup({ s0: '107', s6: null }), {}, 'wrong_slot', 's0', '107'); one(lineup({ s6: '103' }), {}, 'wrong_slot', 's6', '103');   // a QB fits QB and Superflex only
  one(lineup({ s7: '104' }), {}, 'twice', 's7', '104'); one(lineup({ s7: '999' }), {}, 'not_on_roster', 's7', '999'); one(lineup({ s99: '107' }), {}, 'wrong_slot', 's99', '107');
  one(lineup(), { set: { 114: { status: 'taxi' } } }, 'taxi', 's5', '114'); one(lineup(), { set: { 114: { status: 'ir' } } }, 'ir', 's5', '114');
  one(lineup({ s6: '107' }), { set: { 107: { nflTeam: 'STA' } } }, 'locked_in', 's6', '107'); one(lineup({ s6: '107' }), { set: { 106: { nflTeam: 'PAS' } } }, 'locked_out', null, '106');
  one(lineup(), { set: { 109: { nflTeam: 'BYE', bye: WEEK } } }, 'bye', 's3', '109');   // MFL: "League rules forbid starting players on a Bye week"
  assert.equal(L.checkLineup(lineup(), ctx({ set: Object.fromEntries(FULL.map((id) => [id, { nflTeam: 'FIN' }])) })).state, 'legal', 'everyone has played and nothing changed');
  // too many at a position is caught by count as well, and too few when no room is left for them
  const many = L.checkLineup(lineup({ s6: '103' }), ctx()); assert.ok(many.problems.some((p) => p.code === 'too_many' && p.pos === 'QB'));
  const few = L.checkLineup(lineup({ s5: '107' }), ctx()); assert.ok(few.problems.some((p) => p.code === 'too_few' && p.pos === 'TE'));
  const gap = L.checkLineup(lineup({ s5: null }), ctx()); assert.deepEqual([gap.state, gap.empty, gap.filled, codes(gap.warnings)], ['incomplete', ['s5'], 17, ['empty']]);
});
test('unknown is never fine: a kickoff, game, status, position, injury list or submitted lineup that isn’t known can’t be confirmed', () => {
  const said = (slots, over) => { const r = L.checkLineup(slots, ctx(over)); return [r.state, ...codes(r.unknowns)]; };
  assert.deepEqual(said(lineup({ s6: '107' }), { set: { 107: { nflTeam: 'TBD' } } }), ['unconfirmed', 'kickoff_unknown']); assert.deepEqual(said(lineup({ s6: '107' }), { set: { 107: { nflTeam: 'NOG' } } }), ['unconfirmed', 'game_unknown']);
  assert.deepEqual(said(lineup({ s6: '107' }), { set: { 107: { nflTeam: 'FA' } } }), ['unconfirmed', 'no_nfl_team']); assert.deepEqual(said(lineup({ s6: '107' }), { set: { 106: { nflTeam: 'TBD' } } }), ['unconfirmed', 'kickoff_unknown'], 'he may have started, so he may not be free to bench');
  assert.deepEqual(said(lineup(), { set: { 106: { status: 'something new' } } }), ['unconfirmed', 'status_unknown']); assert.deepEqual(said(lineup(), { set: { 106: { pos: 'XX' } } }), ['unconfirmed', 'position_unknown']);
  assert.deepEqual(said(lineup(), { injuriesKnown: false }), ['unconfirmed', 'injuries_unknown']); assert.deepEqual(said(lineup(), { submitted: null }), ['unconfirmed', 'submitted_unknown']);
  assert.equal(L.checkLineup(lineup(), ctx({ games: null })).state, 'unconfirmed');
  for (const status of ['', 'postponed', undefined]) assert.equal(L.playerLock({ nflTeam: 'X', bye: 7 }, { games: { X: { status, kickoff: NOW / 1000 + 9 } }, week: WEEK, now: NOW }).state, 'unknown');
  assert.equal(L.playerLock({ nflTeam: 'OPN', bye: WEEK }, { games: GAMES, week: WEEK, now: NOW }).state, 'unknown', 'a bye and a game at once');
  assert.equal(L.playerLock({ nflTeam: 'STA', bye: 7 }, { games: GAMES, week: WEEK + 1, currentWeek: WEEK, now: NOW }).state, 'open', 'nobody has started in a later week');
  // out and doubtful are violations MFL allows, so they are warnings; questionable is not even that
  assert.deepEqual(codes(L.checkLineup(lineup(), ctx({ injury: (id) => ({ 101: 'Out', 102: 'Doubtful', 104: 'Questionable' })[id] })).warnings), ['doubtful', 'out']);
  const none = L.checkLineup(lineup(), ctx({ projected: () => null })); assert.deepEqual([none.total, none.without, none.state], [null, 18, 'legal'], 'no projection is not a zero');
});

test('Optimal Lineup is the best legal lineup there is: 1,500 made-up teams, every possible lineup tried', () => {
  let locked = 0, beaten = 0, lost = 0, blind = 0, unlike = 0; const kept = [];
  for (let seed = 1; seed <= 1500; seed++) {
    const w = madeUp(seed), on = new Set(ids(w.draft)), was = new Set(w.ctx.submitted);
    const unknown = (p) => on.has(p.id) && w.points.get(p.id) === null && p.status === 'active' && ['OPN', 'LAT'].includes(p.nflTeam) && !RISKY.includes(w.hurt.get(p.id));   // his projection isn’t known, and nothing else is wrong: he stays
    const rows = w.players.map((p) => ({ ...p, points: w.points.get(p.id), risky: RISKY.includes(w.hurt.get(p.id)), must: p.status === 'active' && ((was.has(p.id) && !w.leaves(p)) || unknown(p)), may: p.status === 'active' && p.bye !== WEEK && (w.free(p) || (was.has(p.id) && w.leaves(p))) && (on.has(p.id) || !RISKY.includes(w.hurt.get(p.id))) }));
    const best = L.optimalLineup(w.draft, w.ctx), want = bruteBest(rows), of = (list) => { const s = list.map((id) => rows.find((r) => r.id === id)); return [s.length, -s.filter((r) => r.risky).length, -s.filter((r) => r.points === null).length, round(s.reduce((n, r) => n + (r.points ?? 0), 0))]; };
    assert.ok(want); if (!best) { assert.equal(want[0], -want[2], `seed ${seed}: only when nobody has a projection`); continue; }
    assert.deepEqual(of(best.starters).map((v) => v + 0), want.map((v) => round(v) + 0), `seed ${seed}`);
    assert.deepEqual([...best.starters].sort(), ids(best.slots).sort(), `seed ${seed}: everyone has a spot`); assert.ok(reallyLegal(best.slots, w), `seed ${seed}`); assert.notEqual(best.check.state, 'illegal', `seed ${seed}: ${codes(best.check.problems)}`);
    for (const p of w.players) if (p.status !== 'active') assert.ok(!best.starters.includes(p.id)); if (rows.some((r) => r.must)) locked++;
    // The phone app's rule on the same team, from the lineup MFL has.
    if (!ids(w.submitted).length) continue; if (w.players.some((p) => was.has(p.id) && w.points.get(p.id) === null)) { unlike++; continue; }   // the phone’s rule benches a starter without a projection, so the two are compared only where every starter has one
    const S = { model: { week: WEEK, byId: Object.fromEntries(w.players.map((p) => [p.id, p])) }, intel: { mu: { [WEEK]: { state: 'ok', data: { games: GAMES }, at: 1 } } }, nowMs: NOW }, start = Object.fromEntries(P.SLOTS.map((s, i) => [s.id, w.submitted[SPOT(i)]]));
    const team = { players: w.players.filter((p) => p.nflTeam !== 'TBD' && (was.has(p.id) || !RISKY.includes(w.hurt.get(p.id)))) }, value = (id) => { const v = w.points.get(id); return RISKY.includes(w.hurt.get(id)) ? (v ?? 0) - 1000 : v; };
    if (w.players.some((p) => p.nflTeam === 'TBD' && was.has(p.id))) continue;   // the phone treats an unknown kickoff as open; compared only where both say the same
    const phone = Object.values(P.optimal(S, team, start, (p) => value(p.id))).filter(Boolean), mine = L.optimalLineup(w.submitted, w.ctx); if (!mine) continue; blind++;
    const a = of(phone), b = of(mine.starters), d = b.findIndex((v, i) => Math.abs(v - a[i]) > 1e-9); if (d >= 0) { assert.ok(b[d] > a[d], `seed ${seed}: the phone’s rule never beats this one`); beaten++; if (kept.length < 1) kept.push(seed); } if (phone.length < ids(w.submitted).length) lost++;
  }
  if (process.env.SHOW) console.log({ locked, blind, beaten, lost, kept });
  assert.ok(locked > 800); assert.ok(unlike > 100); assert.ok(blind > 100, String(blind)); assert.ok(beaten > 5, `the phone’s rule fell short ${beaten} times of ${blind}`); assert.ok(lost > 0);
});
test('a started player shown at Flex doesn’t block it: he is shown at his own position and the better player starts', () => {
  const set = { 106: { nflTeam: 'STA' }, 102: { nflTeam: 'STA' } }, points = { 113: 25, 105: 4 }, c = ctx({ set, projected: (id) => points[id] ?? 10 }), best = L.optimalLineup(lineup(), c);
  assert.deepEqual([best.start, best.sit, best.gain], [['113'], ['105'], 21]); assert.equal(best.check.state, 'legal'); assert.deepEqual([best.slots.s6, best.slots.s2], ['113', '106']); assert.equal(best.slots.s8, '102');
  const page = bestLineup({ slots: SLOTS, draft: lineup(), players: c.players, games: GAMES, week: WEEK, projected: c.projected, now: NOW }); assert.deepEqual([page.start, page.sit, page.total], [['113'], ['105'], best.total]);
  // a started RB in Superflex: the bench QB starts there and an open RB sits
  const sf = L.optimalLineup(lineup({ s8: '107' }), ctx({ set: { 107: { nflTeam: 'FIN' } }, submitted: ids(lineup({ s8: '107' })), projected: (id) => ({ 102: 22, 104: 3 })[id] ?? 10 })); assert.deepEqual([sf.start, sf.sit, sf.slots.s8], [['102'], ['104'], '102']);
});
// Keith, 2026-12-24: Optimal Lineup uses 100% of MFL's published projections. League rule G3: a starter listed Out is always a violation; a doubtful one only if he doesn't play.
test('Optimal Lineup uses MFL’s whole projection: a questionable or doubtful listing changes no choice, no total and no gain', () => {
  const soft = ['Questionable', 'Doubtful'], points = { 113: 10.1 };
  for (const s of soft) {
    const best = L.optimalLineup(lineup(), ctx({ projected: (id) => points[id] ?? 10, injury: (id) => (id === '113' ? s : null) }));
    assert.deepEqual([best.start, best.gain, best.total], [['113'], 0.1, 180.1], `${s}: a tenth of a point more is enough`);   // 17 × 10 + 10.1
  }
  // a doubtful starter with the higher projection is not replaced by a healthy player with a lower one; one listed out is
  const lower = (status) => L.optimalLineup(lineup(), ctx({ projected: (id) => (id === '105' ? 12 : FULL.includes(id) ? 10 : 9), injury: (id) => (id === '105' ? status : null) }));
  for (const s of soft) assert.deepEqual([lower(s).better, lower(s).sit], [false, []], s); assert.deepEqual([lower('Out').sit, lower('Out').safer], [['105'], 1]);
  let seen = 0;
  for (let seed = 1; seed <= 600; seed++) {
    const w = madeUp(seed), listed = (id) => w.hurt.get(id) ?? null, plain = { ...w.ctx, injury: (id) => (soft.includes(listed(id)) ? null : listed(id)) }, a = L.optimalLineup(w.draft, { ...w.ctx, injury: listed }), b = L.optimalLineup(w.draft, plain);
    assert.deepEqual([a?.total, a?.gain, a?.starters.length, a?.better], [b?.total, b?.gain, b?.starters.length, b?.better], `seed ${seed}`); if (a?.starters.some((id) => soft.includes(listed(id)))) seen++;
  }
  assert.ok(seen > 100, `${seen} lineups had one`);
});
test('a starter without a projection is not known, never 0: nobody replaces him on points, and a real reason still does', () => {
  // the review's own case: he has no projection and the bench RB has 0.5
  const none = (id) => (over) => ctx({ projected: (x) => (x === id ? null : FULL.includes(x) ? 10 : x === '107' ? 0.5 : 0), ...over }), at = none('105');
  const plain = L.optimalLineup(lineup(), at()); assert.deepEqual([plain.better, plain.start, plain.sit], [false, [], []]); assert.ok(plain.starters.includes('105'));
  // even a 30-point player at his position takes a projected starter's spot, never his; that gain is known, because he is in both lineups
  const strong = L.optimalLineup(lineup(), ctx({ projected: (x) => (x === '105' ? null : x === '107' ? 30 : 10) })); assert.ok(strong.starters.includes('105')); assert.deepEqual([strong.start, strong.sit.length, strong.gain], [['107'], 1, 20]);
  // real reasons: out, a bye, injured reserve, the taxi squad, not on the roster, no NFL team. The reason is named and no gain is claimed, for the change or for the total
  const cases = [['out', { injury: (x) => (x === '105' ? 'Out' : null) }], ['bye', { set: { 105: { nflTeam: 'BYE', bye: WEEK } } }], ['ineligible', { set: { 105: { status: 'ir' } } }], ['ineligible', { set: { 105: { status: 'taxi' } } }], ['no_team', { set: { 105: { nflTeam: 'FA' } } }]];
  for (const [why, over] of cases) { const c = at(over), best = L.optimalLineup(lineup(), c), list = L.suggestionChanges(lineup(), best.slots, c), one = list.find((x) => x.out.includes('105')); assert.deepEqual([best.better, best.start, best.gain, one?.why, one?.gain], [true, ['107'], null, why, null], why); assert.equal(L.applyChanges(lineup(), list, list.map((x) => x.id), c).gain, null, why); }
  const gone = { ...at(), players: team().filter((p) => p.id !== '105') }, best = L.optimalLineup(lineup(), gone); assert.deepEqual([best.gain, L.suggestionChanges(lineup(), best.slots, gone).find((x) => x.out.includes('105')).why], [null, 'ineligible']);
  // every starter unknown: nothing to suggest, and it isn't "no answer"
  const all = L.optimalLineup(lineup(), ctx({ projected: (x) => (FULL.includes(x) ? null : 25) })); assert.deepEqual([all.better, all.start, all.gain], [false, [], 0]);
  // in 1,500 made-up teams nobody without a projection loses his spot for points, and no gain is given where one of the two isn't known
  let held = 0; for (let seed = 40000; seed < 41500; seed++) { const w = madeUp(seed), b = L.optimalLineup(w.draft, w.ctx); if (!b) continue; for (const id of b.sit) if (w.points.get(id) === null) { const p = w.players.find((x) => x.id === id); assert.ok(p.status !== 'active' || !['OPN', 'LAT'].includes(p.nflTeam) || RISKY.includes(w.hurt.get(id)), `seed ${seed}`); }
    if (b.starters.some((id) => ids(w.draft).includes(id) && w.points.get(id) === null)) held++; if ([...b.start, ...b.sit].some((id) => w.points.get(id) === null)) assert.equal(b.gain, null, `seed ${seed}`); else assert.equal(b.gain, round(b.start.reduce((n, id) => n + w.points.get(id), 0) - b.sit.reduce((n, id) => n + w.points.get(id), 0)) + 0, `seed ${seed}`); }
  assert.ok(held > 200, String(held));
});
test('the injury list has to be read before anything is suggested, as kickoff times do', () => { const c = { projected: (id) => (id === '107' ? 30 : 10) }; assert.ok(L.optimalLineup(lineup(), ctx(c)).better); assert.equal(L.optimalLineup(lineup(), ctx({ ...c, injuriesKnown: false })), null); });
test('a starter listed Out is a lineup violation (league rule G3), so that lineup is never called legal, whether or not anyone can replace him', () => {
  // the only punter is out and nobody else can punt
  const c = ctx({ now: EARLY, injury: (id) => (id === '119' ? 'Out' : null) }), r = L.checkLineup(lineup(), c), best = L.optimalLineup(lineup(), c); assert.equal(r.state, 'violation'); assert.match(r.warnings[0].text, /listed out\. Starting him is a lineup violation/); assert.deepEqual([best.check.state, best.unfixed.map((u) => u.playerId)], ['violation', ['119']]);
  // MFL still takes it, so it can be sent once the owner accepts that; a doubtful starter is a violation only if he then doesn't play
  // past his notice deadline (Saturday 4 PM for this Sunday 4 PM game) it depends on when he was listed, so it is called neither a violation nor legal
  const late = L.checkLineup(lineup(), ctx({ injury: (id) => (id === '119' ? 'Out' : null) })); assert.equal(late.state, 'may_be_violation'); assert.match(late.warnings[0].text, /listed out\. It’s a lineup violation if he was listed out or doubtful by Sat 4:00 PM ET; later news isn’t\.$/);
  assert.equal(L.checkLineup(lineup(), ctx({ injury: (id) => (id === '119' ? 'Doubtful' : null) })).state, 'legal'); assert.equal(L.checkLineup(lineup({ s6: null }), c).state, 'incomplete');
});
test('league rule G3, listing by listing: Out and injured reserve are violations, doubtful is one only if he doesn’t play, and nothing else is called one', () => {
  const as = (status) => { const c = ctx({ now: EARLY, injury: (id) => (id === '119' ? status : null) }), r = L.checkLineup(lineup(), c); return [r.state, r.warnings.map((w) => w.code).join(), r.warnings[0]?.text.replace(/^.*? is /, '') ?? null, L.outViolation(status), L.optimalLineup(lineup(), c).check.state]; };
  assert.deepEqual(as('Out'), ['violation', 'out', 'listed out. Starting him is a lineup violation.', true, 'violation']);
  for (const ir of ['IR', 'IR-R', 'IR-PUP', 'IR-NFI']) assert.deepEqual(as(ir), ['violation', 'out', 'listed on injured reserve. Starting him is a lineup violation.', true, 'violation'], ir);   // every kind of injured reserve MFL lists
  assert.deepEqual(as('Doubtful'), ['legal', 'doubtful', 'listed doubtful. If he doesn’t play, it’s a lineup violation.', false, 'legal']);
  for (const fine of ['Questionable', 'Holdout', '', null]) assert.deepEqual(as(fine), ['legal', '', null, false, 'legal'], String(fine));
  // the rule doesn't name a suspended player: he is flagged, as before, and not called a violation
  assert.deepEqual(as('Suspended'), ['legal', 'out', 'listed suspended.', false, 'legal']);
  // on injured reserve and somebody can replace him: he is replaced for that reason, as when he is out
  const c = ctx({ injury: (id) => (id === '105' ? 'IR-R' : null), projected: (id) => (FULL.includes(id) ? 10 : 1) }), best = L.optimalLineup(lineup(), c); assert.ok(best.sit.includes('105')); assert.equal(L.suggestionChanges(lineup(), best.slots, c).find((x) => x.out.includes('105')).why, 'out');
});
test('a holdout counts in both places: Weeks Ahead and Optimal Lineup treat the listing the same way', () => {
  assert.deepEqual([L.unlikelyToPlay('Holdout'), L.listedOut('Holdout'), L.listingText('Holdout')], [false, false, 'as a holdout']);
  const holds = (id) => (id === '107' ? 'Holdout' : null), best = L.optimalLineup(lineup(), ctx({ projected: (id) => (id === '107' ? 30 : 10), injury: holds })); assert.deepEqual(best.start, ['107']);
  assert.equal(L.weekCoverage({ players: team(), week: WEEK, currentWeek: WEEK, injury: (id) => (id === '119' ? 'Holdout' : null) }).state, 'covered'); assert.equal(L.weekCoverage({ players: team(), week: WEEK, currentWeek: WEEK, injury: (id) => (id === '119' ? 'Out' : null) }).state, 'short');
});
test('one starter on a bye with nobody to replace him no longer hides every other improvement', () => {
  const set = { 119: { nflTeam: 'BYE', bye: WEEK } }, c = ctx({ set, projected: (id) => (id === '113' ? 30 : 10) }), best = bestLineup({ slots: SLOTS, draft: lineup(), players: c.players, games: GAMES, week: WEEK, projected: c.projected, now: NOW });
  assert.deepEqual([best.start, best.slots.s10, best.fills], [['113'], null, 0]); assert.ok(best.sit.includes('119')); assert.deepEqual(best.unfixed, [{ code: 'empty', slot: 's10', playerId: null }]); assert.equal(best.check.state, 'incomplete');
  assert.deepEqual(best.changes.map((x) => x.why), ['bye', 'points']); const only = L.optimalLineup(lineup(), ctx({ set })); assert.equal(only.better, false, 'an empty spot for a bye is not an improvement on its own');
});
test('ties change nobody, a player staged before his kickoff isn’t taken as locked in, and taxi or IR players are named apart', () => {
  assert.equal(L.optimalLineup(lineup(), ctx()).better, false); assert.deepEqual(L.optimalLineup(lineup(), ctx()).start, []);
  const late = L.optimalLineup(lineup({ s6: '107' }), ctx({ set: { 107: { nflTeam: 'STA' } }, projected: (id) => (id === '107' ? 40 : 10) })); assert.ok(!late.starters.includes('107')); assert.ok(late.better); assert.equal(late.check.state, 'legal');
  const set = { 107: { status: 'taxi' }, 113: { status: 'ir' }, 108: { status: 'taxi', nflTeam: 'STA' }, 112: { status: 'taxi' }, 116: { status: 'taxi' } }, points = { 107: 30, 113: 18, 108: 50, 112: 3, 116: 60 };
  const best = L.optimalLineup(lineup(), ctx({ set, projected: (id) => points[id] ?? 10, injury: (id) => (id === '116' ? 'Out' : null) }));
  assert.deepEqual(best.needsMove, [{ playerId: '107', status: 'taxi', gain: 20, fills: 0 }, { playerId: '113', status: 'ir', gain: 8, fills: 0 }]); for (const id of Object.keys(set)) assert.ok(!best.starters.includes(id));
  assert.equal(L.optimalLineup(lineup(), ctx({ games: null })), null); assert.equal(L.optimalLineup(lineup(), ctx({ projected: () => null })), null);
});

test('accepting any part of the suggestion: every subset on 700 made-up teams is recalculated, and none is called legal when it isn’t', () => {
  let subsets = 0, sizes = 0, tied = 0;
  for (let seed = 5000; seed < 5700; seed++) {
    const w = madeUp(seed, { small: seed % 3 === 0 }), best = L.optimalLineup(w.draft, w.ctx); if (!best) continue;
    const changes = L.suggestionChanges(w.draft, best.slots, w.ctx), n = changes.length; if (!n) { assert.deepEqual([...best.starters].sort(), ids(w.draft).sort()); continue; }
    assert.equal(new Set(changes.map((x) => x.id)).size, n); assert.deepEqual(changes.flatMap((x) => x.in).sort(), [...best.start].sort()); assert.deepEqual(changes.flatMap((x) => x.out).sort(), [...best.sit].sort());
    if (changes.some((x) => x.needs.length)) tied++; sizes = Math.max(sizes, n);
    const begin = L.checkLineup(w.draft, w.ctx).state !== 'illegal', all = n <= 8 ? Array.from({ length: 1 << n }, (_, i) => i) : Array.from({ length: 256 }, () => Math.floor(w.r() * 2 ** n));
    for (const set of all) {
      const taken = changes.filter((_, i) => set >> i & 1), r = L.applyChanges(w.draft, changes, taken.map((x) => x.id), w.ctx), where = `seed ${seed} set ${set.toString(2)}`; subsets++;
      const out = new Set(taken.flatMap((x) => x.out)), expect = [...ids(w.draft).filter((id) => !out.has(id)), ...taken.flatMap((x) => x.in)];
      assert.deepEqual([...r.starters].sort(), [...expect].sort(), where); const known = expect.map((id) => w.points.get(id)).filter((v) => v !== null); assert.equal(r.total, known.length ? round(known.reduce((a, b) => a + b, 0)) : null, where); assert.equal(r.without, expect.length - known.length);
      const fine = ids(r.slots).length === expect.length && reallyLegal(r.slots, w); assert.equal(r.check.state !== 'illegal', fine, `${where} ${r.check.state} ${codes(r.check.problems)}`);
      if (begin) assert.ok(fine, `${where}: from a legal lineup, every choice is legal`); else { assert.equal(fine, changes.every((x) => !['bye', 'ineligible'].includes(x.why) || taken.includes(x)), where); for (const x of taken) if (fine) assert.ok(x.needs.every((id) => taken.some((y) => y.id === id)), where); }
      if (!fine) { assert.ok(r.needs?.length, where); assert.ok(reallyLegal(L.applyChanges(w.draft, changes, [...taken.map((x) => x.id), ...r.needs], w.ctx).slots, w), where); }
    }
    const full = L.applyChanges(w.draft, changes, changes.map((x) => x.id), w.ctx); assert.equal(full.total, best.total); assert.deepEqual([...full.starters].sort(), [...best.starters].sort());
    for (const x of changes) if (x.why === 'points' && x.gain !== null && !x.out.concat(x.in).some((id) => RISKY.includes(w.hurt.get(id)))) assert.ok(x.gain >= 0, `seed ${seed}: a change made for points never costs points`);
  }
  if (process.env.SHOW) console.log({ subsets, sizes, tied });
  assert.ok(subsets > 8000, String(subsets)); assert.ok(sizes >= 8); assert.ok(tied > 100);
});
test('a starter with no NFL team can always be benched, and is never put in as if he had a game (TEST ENV, Dec 24)', () => {
  const c = ctx({ set: { 106: { nflTeam: 'FA' } }, projected: (id) => (id === '106' ? 0 : id === '107' ? 12 : 10) }), was = lineup();
  const swap = L.putPlayer(was, 's6', '107', c); assert.deepEqual([swap.ok, swap.slots.s6], [true, '107']); const out = L.putPlayer(was, 's6', null, c); assert.deepEqual([out.ok, out.slots.s6], [true, null]);
  assert.equal(L.checkLineup(swap.slots, c).state, 'legal'); assert.equal(L.checkLineup(was, c).state, 'unconfirmed', 'leaving him in is still said');
  const best = L.optimalLineup(was, c); assert.ok(!best.starters.includes('106') && best.starters.includes('107')); assert.equal(best.gain, 12); assert.equal(L.clearUnlocked(was, c).s6, null);
  const d = L.stage(L.startDraft({ franchiseId: '0001', week: WEEK, slots: was }), swap.slots); assert.equal(L.revalidate(d, c).state, 'ok');
  const add = ctx({ set: { 107: { nflTeam: 'FA' } }, projected: (id) => (id === '107' ? 99 : 10) }); assert.equal(L.putPlayer(was, 's6', '107', add).ok, false); assert.ok(!L.optimalLineup(was, add).starters.includes('107'));
  const lost = ctx({ set: { 106: { nflTeam: 'NOG' } } }); assert.equal(L.putPlayer(was, 's6', null, lost).ok, false, 'a team missing from the games read is still held');
});
test('a change that needs another says so', () => {
  // The draft holds a player since moved to the taxi squad. Taking only the other change leaves him in, so it isn't legal, and the change that removes him is named.
  const c = ctx({ set: { 114: { status: 'taxi' } }, projected: (id) => (id === '113' ? 30 : 10) }), best = L.optimalLineup(lineup(), c), changes = L.suggestionChanges(lineup(), best.slots, c), fix = changes.find((x) => x.out.includes('114')), other = changes.find((x) => x.in.includes('113'));
  assert.equal(fix.why, 'ineligible'); const r = L.applyChanges(lineup(), changes, [other.id], c); assert.deepEqual([r.check.state, r.needs], ['illegal', [fix.id]]); assert.deepEqual([other.needs, fix.needs], [[fix.id], []]); assert.equal(L.applyChanges(lineup(), changes, [fix.id], c).needs, null);
  // Hand-made changes that only work as a pair: a second TE out and a third QB in is over the limit until a QB leaves.
  const made = [{ id: 'a', out: ['106'], in: ['103'] }, { id: 'b', out: ['101'], in: ['107'] }], a = L.applyChanges(lineup(), made, ['a'], ctx()); assert.equal(a.check.state, 'illegal'); assert.ok(a.check.problems.some((p) => p.code === 'no_room')); assert.deepEqual(a.needs, ['b']); assert.equal(L.applyChanges(lineup(), made, ['a', 'b'], ctx()).check.state, 'legal');
});

test('one draft for both views: stage, undo, discard, count, and a change of slot alone is not a change', () => {
  const store = L.createDrafts(), seen = []; const stop = store.subscribe((d, k) => seen.push([k, d && L.countChanges(d)])), d0 = L.startDraft({ franchiseId: '0001', week: 16, slots: lineup() });
  const d1 = store.set(L.stage(d0, lineup({ s6: '107' }), 'one')), d2 = store.set(L.stage(d1, lineup({ s6: '107', s0: '103' }), 'two')); assert.equal(store.get('0001', 16), d2); assert.equal(store.get('0001', 17), null); assert.equal(store.get('0002', 16), null);
  assert.deepEqual([L.countChanges(d0), L.countChanges(d1), L.countChanges(d2)], [0, 1, 2]); assert.deepEqual(L.compareDraft(d2), { start: ['103', '107'], sit: ['101', '106'], moved: [], changed: true });
  assert.deepEqual(L.undo(d2).slots, d1.slots); assert.deepEqual(L.undo(L.undo(d2)).slots, d0.slots); assert.equal(L.canUndo(L.undo(L.undo(d2))), false); assert.deepEqual(L.discard(d2).slots, lineup()); assert.equal(L.canUndo(L.discard(d2)), false);
  const shown = L.stage(d0, lineup({ s1: '105', s2: '104' })); assert.deepEqual([L.countChanges(shown), L.compareDraft(shown).moved.length, L.compareDraft(shown).changed], [0, 2, false]); assert.equal(L.stage(d0, lineup()), d0);
  assert.throws(() => { d2.slots.s0 = 'x'; }); assert.equal(store.unsaved().length, 1); store.drop('0001', 16); assert.equal(store.get('0001', 16), null); stop(); store.set(d1); assert.deepEqual(seen, [['0001:16', 1], ['0001:16', 2], ['0001:16', null]]);
  const c = ctx({ set: { 104: { nflTeam: 'STA' }, 109: { nflTeam: 'TBD' }, 110: { nflTeam: 'BYE', bye: WEEK } } }), cleared = L.clearUnlocked(lineup(), c); assert.deepEqual(ids(cleared), ['104', '109'], 'the started and the unconfirmed player stay'); assert.equal(L.clearUnlocked(lineup({ s6: '107' }), ctx({ set: { 107: { nflTeam: 'STA' } } })).s6, null, 'staged, never submitted: he isn’t locked in');
});
test('picking a player for a slot: only what the rules allow, on 400 made-up teams', () => {
  let shifted = 0, direct = 0;
  for (let seed = 9000; seed < 9400; seed++) {
    const w = madeUp(seed), key = SPOT(Math.floor(w.r() * 18)), before = JSON.stringify(w.draft), here = w.draft[key], was = new Set(w.ctx.submitted), byId = new Map(w.players.map((p) => [p.id, p])), startedLegal = reallyLegal(w.draft, w);
    const list = L.choicesForSlot(w.draft, key, w.ctx); assert.equal(new Set(list.map((x) => x.playerId)).size, list.length);
    for (const p of w.players) {
      if (ids(w.draft).includes(p.id)) continue; const r = L.putPlayer(w.draft, key, p.id, w.ctx), hereOpen = !here || w.leaves(byId.get(here)) || !was.has(here), next = [...ids(w.draft).filter((id) => id !== here || !hereOpen), p.id];
      const can = p.status === 'active' && p.bye !== WEEK && (w.free(p) || was.has(p.id)) && seatable(next.map((id) => byId.get(id).pos)); assert.equal(r.ok, can, `seed ${seed} ${key} ${p.id} ${r.code}`); assert.equal(list.some((x) => x.playerId === p.id), can);
      if (!r.ok) { assert.deepEqual(r.slots, w.draft); assert.ok(r.why); continue; } assert.deepEqual(ids(r.slots).sort(), next.sort()); if (r.shifted.length) shifted++; else direct++; if (startedLegal) assert.ok(reallyLegal(r.slots, w), `seed ${seed}`);
    }
    assert.equal(JSON.stringify(w.draft), before);
  }
  assert.ok(direct > 500); assert.ok(shifted > 50);
  const shift = L.putPlayer(lineup({ s1: null, s7: '107' }), 's1', '112', ctx({ set: { 106: { nflTeam: 'STA' } }, submitted: ids(lineup({ s1: null, s7: '107' })) })); assert.deepEqual([shift.slots.s1, shift.slots.s6, shift.slots.s7, shift.shifted], ['107', '106', '112', ['107']], 'the player who hasn’t started is the one shown elsewhere');
  assert.equal(L.putPlayer(lineup(), 's6', null, ctx({ set: { 106: { nflTeam: 'STA' } } })).ok, false); const swap = L.putPlayer(lineup(), 's6', '104', ctx()); assert.deepEqual([swap.ok, swap.slots.s6, swap.slots.s1], [true, '104', '106']); assert.equal(L.putPlayer(lineup(), 's0', '104', ctx()).ok, false);
});
test('fresh data: a change is never dropped and never passed as valid', () => {
  const d = L.stage(L.startDraft({ franchiseId: '0001', week: WEEK, slots: lineup() }), lineup({ s6: '107', s0: '103' })), at = (over) => L.revalidate(d, ctx(over)), said = (r) => r.flags.map((f) => [f.playerId, f.code, f.staged, f.blocking]);
  const ok = at({}); assert.deepEqual([ok.state, ok.flags, ok.submittedChanged], ['ok', [], null]); assert.equal(ok.draft, d);
  const cases = [[{ set: { 107: { nflTeam: 'STA' } } }, [['107', 'kicked_off', true, true]]], [{ set: { 106: { nflTeam: 'FIN' } } }, [['106', 'kicked_off', true, true]]], [{ set: { 107: { status: 'taxi' } } }, [['107', 'taxi', true, true]]], [{ set: { 107: { status: 'ir' } } }, [['107', 'ir', true, true]]], [{ set: { 114: { status: 'ir' } } }, [['114', 'ir', false, true]]], [{ set: { 107: { nflTeam: 'BYE', bye: WEEK } } }, [['107', 'bye', true, true]]]];
  for (const [over, want] of cases) { const r = at(over); assert.deepEqual(said(r), want); assert.equal(r.state, 'attention'); assert.equal(r.check.state, 'illegal'); assert.equal(r.draft, d); }
  const gone = L.revalidate(d, { ...ctx(), players: team().filter((p) => p.id !== '107') }); assert.deepEqual([gone.state, said(gone), gone.check.state], ['attention', [['107', 'gone', true, true]], 'illegal']);
  const moot = L.revalidate(d, { ...ctx(), players: team().filter((p) => p.id !== '106'), submitted: FULL.filter((id) => id !== '106') }); assert.deepEqual([said(moot), moot.submittedChanged, moot.check.state], [[['106', 'gone', true, false]], { added: [], removed: ['106'] }, 'legal']); assert.equal(moot.state, 'attention');
  const tbd = at({ set: { 107: { nflTeam: 'TBD' } } }); assert.deepEqual([tbd.state, said(tbd)], ['unconfirmed', [['107', 'kickoff_unknown', true, true]]]); assert.equal(at({ games: null }).state, 'unconfirmed');
  // MFL's lineup changed meanwhile: said, and carried over only when asked
  const theirs = lineup({ s8: '103', s7: '112' }), r = at({ submitted: ids(theirs) }); assert.deepEqual([r.state, r.submittedChanged], ['attention', { added: ['112', '103'], removed: ['111', '102'] }]);
  const c = ctx({ set: { 106: { nflTeam: 'STA' } } }), again = L.rebase(d, theirs, c); assert.deepEqual([again.kept.sort(), again.lost.map((x) => [x.playerId, x.code])], [['101', '103', '107'], [['106', 'kicked_off']]]); assert.deepEqual(L.compareDraft(again.draft), { start: ['107'], sit: ['101'], moved: L.compareDraft(again.draft).moved, changed: true }); assert.equal(L.checkLineup(again.draft.slots, { ...c, submitted: ids(theirs) }).state, 'legal');
});
test('carrying changes over accounts for every one of them: 300 made-up drafts', () => {
  for (let seed = 20000; seed < 20300; seed++) {
    const w = madeUp(seed), d = L.stage(L.startDraft({ franchiseId: '0001', week: WEEK, slots: w.submitted }), w.draft), theirs = randomLineup(w.players.filter((p) => p.status === 'active'), rng(seed + 1)), mine = L.compareDraft(d), r = L.rebase(d, theirs, w.ctx);
    assert.deepEqual([...r.kept, ...r.lost.map((x) => x.playerId)].sort(), [...mine.start, ...mine.sit].sort(), `seed ${seed}`); const on = ids(r.draft.slots); assert.equal(new Set(on).size, on.length); for (const id of mine.start) assert.equal(on.includes(id), r.kept.includes(id)); for (const id of mine.sit) if (r.kept.includes(id)) assert.ok(!on.includes(id)); for (const id of ids(theirs)) assert.ok(on.includes(id) || mine.sit.includes(id));
  }
});
test('copying a lineup to a later week: everyone who can start goes in, everyone else is named with why, and nobody is added', () => {
  const LATER = WEEK + 2, set = { 101: { bye: LATER }, 104: { status: 'ir' }, 109: { status: 'taxi' }, 117: { nflTeam: 'FA' } }, at = (over = {}) => ctx({ set, week: LATER, currentWeek: WEEK, submitted: [], games: null, ...over });
  const r = L.copyLineup([...FULL, '999', '105'], at()); assert.deepEqual(r.left.map((x) => [x.playerId, x.code]).sort(), [['101', 'bye'], ['104', 'ir'], ['109', 'taxi'], ['117', 'no_nfl_team'], ['999', 'not_on_roster']]);
  assert.deepEqual(ids(r.slots).sort(), FULL.filter((id) => !set[id]).sort()); assert.ok(reallyLegal(r.slots, { players: team(set).map((p) => ({ ...p, bye: p.bye === LATER ? WEEK : 1 })), ctx: { submitted: [] } })); assert.ok(r.left.every((x) => x.text.length > 5 && !/undefined/.test(x.text)));
  // who has started this week says nothing about a later one, and a listing doesn't stop a copy
  assert.equal(L.copyLineup(FULL, at({ set: Object.fromEntries(FULL.map((id) => [id, { nflTeam: 'FIN' }])), games: GAMES, injury: () => 'Out' })).left.length, 0);
  // more than fits: the ones left over are named, never dropped quietly
  const many = L.copyLineup(['101', '102', '103', '117', '118', '119'], at({ set: {} })); assert.equal(ids(many.slots).length, 4); assert.deepEqual(many.left.map((x) => x.code), ['no_room', 'no_room']); assert.deepEqual([...ids(many.slots), ...many.left.map((x) => x.playerId)].sort(), ['101', '102', '103', '117', '118', '119']);
  assert.deepEqual(L.copyLineup([], at()), { slots: many.slots && Object.fromEntries(Object.keys(many.slots).map((k) => [k, null])), left: [] });
});
test('a later week can be sent without kickoff times; this week can’t, and neither can it on an old roster', () => {
  const LATER = WEEK + 1, d = L.stage(L.startDraft({ franchiseId: '0001', week: LATER, slots: {} }), lineup()), at = (over) => ctx({ week: LATER, currentWeek: WEEK, submitted: [], games: null, ...over }), reads = { rosterReadAt: NOW - 5000, gamesReadAt: null };
  assert.equal(L.readyToSend(d, at(), reads).result, 'pass'); assert.equal(L.readyToSend(d, at({ currentWeek: LATER }), reads).result, 'unconfirmed'); assert.equal(L.readyToSend(d, at({ currentWeek: null }), reads).result, 'unconfirmed'); assert.equal(L.readyToSend(d, at(), { rosterReadAt: null }).result, 'unconfirmed');
  assert.equal(L.readyToSend(d, at({ set: { 109: { bye: LATER } } }), reads).result, 'fail');
});
test('just before sending: pass only on fresh reads with nothing wrong, and nothing is sent', () => {
  const d = L.stage(L.startDraft({ franchiseId: '0001', week: WEEK, slots: lineup() }), lineup({ s6: '107' })), fresh = { rosterReadAt: NOW - 5000, gamesReadAt: NOW - 5000 }, go = (over = {}, reads = fresh, draft = d) => { const r = L.readyToSend(draft, ctx(over), reads); return [r.result, codes(r.reasons), codes(r.confirm)]; };
  assert.deepEqual(go(), ['pass', [], []]); assert.deepEqual(L.readyToSend(d, ctx(), fresh).starters, ids(d.slots));
  assert.deepEqual(go({}, { ...fresh, rosterReadAt: NOW - 200000 }), ['unconfirmed', ['old_rosters'], []]); assert.deepEqual(go({}, {}), ['unconfirmed', ['old_games', 'old_rosters'], []]); assert.equal(go({}, { ...fresh, gamesReadAt: NOW + 900000 })[0], 'unconfirmed');
  assert.deepEqual(go({ set: { 107: { nflTeam: 'PAS' } } }), ['fail', ['locked_in'], []]); assert.deepEqual(go({ set: { 106: { nflTeam: 'STA' } } }), ['fail', ['locked_out'], []]); assert.deepEqual(go({ set: { 107: { status: 'taxi' } } }), ['fail', ['taxi'], []]); assert.equal(go({ week: WEEK + 1 })[0], 'fail');
  assert.deepEqual(go({ set: { 107: { nflTeam: 'TBD' } } }), ['unconfirmed', ['kickoff_unknown'], []]); assert.deepEqual(go({ set: { 101: { nflTeam: 'FA' } } }), ['pass', [], ['no_nfl_team']], 'a starter nobody touched is said, not blocking'); assert.equal(go({ submitted: null })[0], 'unconfirmed'); assert.equal(go({ games: null })[0], 'unconfirmed');
  assert.deepEqual(go({ injury: (id) => (id === '107' ? 'Out' : null) }), ['pass', [], ['out']]); assert.deepEqual(go({}, fresh, L.stage(d, lineup({ s6: '107', s9: null }))), ['pass', [], ['empty']]); assert.deepEqual(go({ submitted: ids(lineup({ s6: '107' })) })[1], ['no_change']); assert.deepEqual(go({ submitted: ids(lineup({ s7: '112' })) }), ['pass', [], ['submitted_changed']]);
  assert.equal(go({}, fresh, L.stage(d, Object.fromEntries(Object.keys(lineup()).map((k) => [k, null]))))[0], 'fail');
  for (let seed = 30000; seed < 30400; seed++) { const w = madeUp(seed), x = L.stage(L.startDraft({ franchiseId: '0001', week: WEEK, slots: w.submitted }), w.draft), r = L.readyToSend(x, w.ctx, fresh); if (r.result === 'pass') assert.ok(reallyLegal(w.draft, w), `seed ${seed}`); if (!reallyLegal(w.draft, w)) assert.equal(r.result, 'fail', `seed ${seed}`); }
});

test('hindsight: the best lineup from that week’s own roster and rules, or a reason there is none', () => {
  const roster = (n, pts = (i) => i) => team().map((p, i) => ({ id: p.id, pos: p.pos, points: pts(i), starter: n.includes(p.id) })), base = { season: 2026, week: 5, final: true, source: 'weekly_results' };
  for (let seed = 1; seed <= 200; seed++) {
    const r = rng(seed), points = new Map(team().map((p) => [p.id, r() < 0.1 ? null : Math.round(r() * 300 - 20) / 10])), rows = team().map((p) => ({ id: p.id, pos: p.pos, bye: p.bye, points: points.get(p.id), starter: FULL.includes(p.id) })), h = L.hindsight({ ...base, roster: rows });
    const want = bruteBest(rows.map((p) => ({ ...p, points: p.points ?? 0, may: true }))); assert.ok(h.ok); assert.equal(h.best.total, round(want[3])); assert.equal(h.best.starters.length, 18); assert.ok(h.left >= 0); assert.equal(h.actual.total, round(FULL.reduce((n, id) => n + (points.get(id) ?? 0), 0)));
  }
  // The same players under older rules: one QB from 2011 to 2021, so the second one can't be in the best lineup then.
  const big = (i) => (i < 3 ? 40 : 5), old = ['101', '104', '105', '109', '110', '114', '106', '111', '117', '119', '120', '121', '124', '125', '128', '129', '122'], h21 = L.hindsight({ ...base, season: 2021, roster: roster(old, big) }), h22 = L.hindsight({ ...base, season: 2022, roster: roster(FULL, big) });
  assert.equal(h21.best.starters.filter((id) => ['101', '102', '103'].includes(id)).length, 1); assert.equal(h22.best.starters.filter((id) => ['101', '102', '103'].includes(id)).length, 2); assert.deepEqual([h21.best.starters.length, h22.best.starters.length], [17, 18]);
  const why = (over) => { const r = L.hindsight({ ...base, roster: roster(FULL), ...over }); assert.equal(r.ok, false); assert.ok(r.reason.endsWith('.')); return r.code; };
  assert.equal(why({ final: false }), 'not_final'); assert.equal(why({ final: undefined }), 'not_final'); assert.equal(why({ season: 2031 }), 'no_rules'); assert.equal(why({ roster: null }), 'no_roster'); assert.equal(why({ roster: [] }), 'no_roster'); assert.equal(why({ roster: roster(FULL).filter((p) => p.starter) }), 'no_roster');
  assert.equal(why({ source: null }), 'status_unknown', 'a list of unknown origin may hold taxi players'); assert.equal(why({ roster: roster(FULL).map((p, i) => (i === 4 ? { ...p, status: 'taxi' } : p)) }), 'status_unknown', 'some placed, some not'); assert.equal(why({ roster: roster(FULL, () => null) }), 'no_scores');
  assert.equal(why({ roster: roster(FULL).map((p) => (p.id === '113' ? { ...p, pos: null } : p)) }), 'position_unknown'); assert.equal(why({ season: 2021 }), 'record_mismatch', '18 starters with two QBs were not legal in 2021'); assert.equal(why({ recordedTotal: 1 }), 'record_mismatch');
  assert.equal(why({ roster: [...roster(FULL), ...Array.from({ length: 6 }, (_, i) => ({ id: `9${i}`, pos: 'WR', points: 1, starter: false }))] }), 'status_unknown', 'more players than an active roster holds');
  const placed = (move) => L.hindsight({ ...base, source: null, roster: roster(FULL, (i) => (i === 12 ? 99 : 5)).map((p) => ({ ...p, status: p.id === '113' ? move : 'active' })) }); assert.ok(placed('active').best.starters.includes('113')); for (const m of ['taxi', 'ir']) assert.ok(!placed(m).best.starters.includes('113'), 'he couldn’t have started that week');
  assert.deepEqual([L.hindsight({ ...base, roster: roster(FULL), mflBest: 1 }).agrees, L.hindsight({ ...base, roster: roster(FULL) }).agrees], [false, null]);
});

test('Weeks Ahead looks at the whole lineup: 600 made-up rosters against trying every lineup', () => {
  const seen = { covered: 0, uncertain: 0, short: 0 }; let onlyWhole = 0;
  for (let seed = 1; seed <= 600; seed++) {
    const r = rng(seed * 7), pick = (l) => l[Math.floor(r() * l.length)], hurt = new Map(), tight = r();
    const players = SQUAD.flatMap(([pos, k]) => Array.from({ length: Math.max(0, k - (r() < tight * 0.5 ? 1 : 0) + (r() < 0.2 ? 1 : 0)) }, () => ({ pos }))).map((p, i) => { const id = String(200 + i); hurt.set(id, r() < 0.1 ? pick(['IR', 'IR-R', 'Suspended', 'Out', 'Questionable', 'Doubtful', 'Retired']) : null); return { ...p, id, status: r() < 0.15 ? pick(['taxi', 'ir']) : 'active', nflTeam: r() < 0.02 ? 'FA' : 'OPN', bye: r() < 0.02 ? null : r() < 0.2 ? 11 : 7 }; });
    const got = L.weekCoverage({ players, week: 11, currentWeek: 9, injury: (id) => hurt.get(id) });
    // Written out by hand: a bye or a retirement is certain; a designation, taxi, IR, no team or an unknown bye is not; Out, doubtful and questionable say nothing about a later week.
    const never = (p) => p.bye === 11 || hurt.get(p.id) === 'Retired', sure = (p) => !never(p) && p.status === 'active' && p.nflTeam !== 'FA' && p.bye !== null && !['IR', 'IR-R', 'Suspended'].includes(hurt.get(p.id));
    const most = (list) => bruteBest(list.map((p) => ({ pos: p.pos, may: true, risky: false, points: 0 })))[0], now = most(players.filter(sure)), top = most(players.filter((p) => !never(p)));
    assert.deepEqual([got.fillable, got.most], [now, top], `seed ${seed}`); assert.equal(got.state, now === 18 ? 'covered' : top === 18 ? 'uncertain' : 'short', `seed ${seed}`); seen[got.state]++;
    assert.equal(got.short.reduce((n, s) => n + s.spots, 0), 18 - now); assert.equal(got.certainlyShort.reduce((n, s) => n + s.spots, 0), 18 - top);
    for (const o of got.options) { const p = players.find((x) => x.id === o.playerId); assert.equal(o.solves, most([...players.filter(sure), p]) === 18); assert.ok(p.status !== 'active' && !never(p)); }
    const listed = [...got.options, ...got.uncertain].map((x) => x.playerId); if (now < 18) for (const p of players) if (!never(p) && !sure(p)) assert.equal(listed.includes(p.id), most([...players.filter(sure), p]) > now, `seed ${seed} ${p.id}`);
    // Position by position everything can look fine while the lineup as a whole is short.
    const n = (pos) => players.filter((p) => sure(p) && p.pos === pos).length; if (now < 18 && [['QB', 1], ['RB', 2], ['WR', 2], ['TE', 1], ['PK', 1], ['PN', 1], ['DL', 2], ['LB', 2], ['DB', 2]].every(([pos, k]) => n(pos) >= k)) onlyWhole++;
  }
  if (process.env.SHOW) console.log({ seen, onlyWhole });
  assert.ok(seen.covered > 60 && seen.uncertain > 60 && seen.short > 30, JSON.stringify(seen)); assert.ok(onlyWhole > 10, `caught only by looking at the whole lineup: ${onlyWhole}`);
});
test('Weeks Ahead says what is certain and what isn’t', () => {
  const at = (set, over = {}) => L.weekCoverage({ players: team(set), week: 11, currentWeek: 9, ...over }); assert.deepEqual([at().state, at().fillable, at().short], ['covered', 18, []]);
  const punter = at({ 119: { bye: 11 } }); assert.deepEqual([punter.state, punter.byes, punter.short.map((s) => s.text)], ['short', ['119'], ['1 PN spot']]);
  const back = L.weekCoverage({ players: [...team({ 119: { bye: 11 } }), { id: '900', pos: 'PN', status: 'ir', nflTeam: 'OPN', bye: 7 }, { id: '901', pos: 'PN', status: 'taxi', nflTeam: 'OPN', bye: 11 }], week: 11, currentWeek: 9, activeLimit: 30 }); assert.deepEqual([back.state, back.options, back.certainlyShort, back.needsRosterSpot], ['uncertain', [{ playerId: '900', move: 'activate', code: 'ir_return', solves: true }], [], true]);
  assert.equal(at({}, { injury: (id) => (id === '119' ? 'Out' : null) }).state, 'covered', 'Out is this week’s news'); assert.equal(at({}, { week: 9, injury: (id) => (id === '119' ? 'Out' : null) }).state, 'short'); assert.equal(at({}, { injury: (id) => (id === '119' ? 'IR' : null) }).state, 'uncertain'); assert.equal(at({}, { injuriesKnown: false }).state, 'uncertain');
  assert.deepEqual(L.weeksAhead({ players: team({ 119: { bye: 11 } }), fromWeek: 10, toWeek: 12, currentWeek: 9 }).map((w) => [w.week, w.state]), [[10, 'covered'], [11, 'short'], [12, 'covered']]);
});

test('earlier kickoffs take the position spots, so the flex spots stay open for late games', () => {
  const kick = { 104: 5, 105: 1, 106: 3, 109: 2, 110: 9, 111: 4, 114: 6, 101: 8, 102: 7 }, r = L.arrangeByKickoff(team().filter((p) => FULL.includes(p.id)), (id) => kick[id] ?? 1); assert.deepEqual(r.unplaced, []); assert.deepEqual([r.slots.s1, r.slots.s2, r.slots.s3, r.slots.s4, r.slots.s0, r.slots.s8], ['105', '106', '109', '111', '102', '101']); assert.deepEqual([r.slots.s6, r.slots.s7].sort(), ['104', '110']);
  for (let seed = 1; seed <= 300; seed++) { const w = madeUp(seed), on = w.players.filter((p) => ids(w.submitted).includes(p.id)), x = L.arrangeByKickoff(on, () => w.r()); assert.deepEqual(x.unplaced, []); assert.deepEqual(ids(x.slots).sort(), on.map((p) => p.id).sort()); assert.ok(L.CURRENT_RULES.slots.every((s) => !x.slots[s.key] || s.allowed.includes(on.find((p) => p.id === x.slots[s.key]).pos))); }
});
test('fast enough to run on every click: a 35-player roster in well under 50 ms', () => {
  let n = 0; const players = [['QB', 4], ['RB', 6], ['WR', 7], ['TE', 4], ['PK', 2], ['PN', 1], ['DL', 4], ['LB', 4], ['DB', 3]].flatMap(([pos, k]) => Array.from({ length: k }, () => ({ id: String(++n), pos, status: n > 30 ? 'taxi' : 'active', nflTeam: n % 5 ? 'OPN' : 'STA', bye: 7 }))), r = rng(4), points = players.map(() => r() * 20), submitted = randomLineup(players.filter((p) => p.status === 'active'), r, { leave: 0 });
  assert.equal(players.length, 35); const args = { players, games: GAMES, week: WEEK, now: NOW, submitted: ids(submitted), projected: (id) => points[Number(id) - 1] }, times = [];
  for (let i = 0; i < 40; i++) { const t = performance.now(), best = L.optimalLineup(submitted, args); L.suggestionChanges(submitted, best.slots, args); times.push(performance.now() - t); } times.sort((a, b) => a - b); if (process.env.SHOW) console.log({ first: times.at(-1), median: times[20] }); assert.ok(times[20] < 25, `${times[20]} ms`);
});

// ---------- the picker on My Matchup: trades of place, who can't go in and why, and one change taken back at a time ----------
test('a trade of place keeps the same eighteen, both spots stay legal, and nobody whose game has started is offered', () => {
  const was = lineup(), here = L.swapsForSlot(was, 's6', ctx()); assert.deepEqual(here.map((x) => x.playerId).sort(), ['104', '105', '111'], 'an RB in Flex can trade with either RB and with the WR in the other Flex; the QB in Superflex can’t come here');
  for (const key of Object.keys(was)) for (const x of L.swapsForSlot(was, key, ctx())) { const r = L.putPlayer(was, key, x.playerId, ctx()); assert.equal(r.ok, true); assert.deepEqual(ids(r.slots).sort(), [...FULL].sort(), 'MFL would see no change'); assert.equal(L.checkLineup(r.slots, ctx()).state, 'legal'); assert.equal(r.slots[key], x.playerId); }
  const begun = { set: { 104: { nflTeam: 'STA' } } }; assert.ok(!L.swapsForSlot(was, 's6', ctx(begun)).some((x) => x.playerId === '104')); assert.deepEqual(L.swapsForSlot(was, 's1', ctx(begun)), [], 'his own spot is locked too');
  assert.deepEqual(L.swapsForSlot(lineup({ s6: null }), 's6', ctx()), [], 'an empty spot has nobody to trade');
});
test('everyone who can’t go in a spot is listed once with a reason, and nobody is both offered and refused', () => {
  const c = ctx({ set: { 107: { status: 'taxi' }, 108: { status: 'ir' }, 112: { nflTeam: 'BYE', bye: WEEK }, 113: { nflTeam: 'FIN' }, 104: { nflTeam: 'STA' } } }), was = lineup(), held = L.heldFromSlot(was, 's6', c), by = Object.fromEntries(held.map((x) => [x.playerId, x]));
  for (const id of ['107', '108', '112', '113', '104']) { assert.ok(by[id], id); assert.ok(by[id].why.length > 8, id); } assert.equal(new Set(held.map((x) => x.playerId)).size, held.length);
  for (const key of Object.keys(was)) { const no = new Set(L.heldFromSlot(was, key, c).map((x) => x.playerId)); for (const id of [...L.choicesForSlot(was, key, c).map((x) => x.playerId ?? x.id), ...L.swapsForSlot(was, key, c).map((x) => x.playerId)]) assert.ok(!no.has(id), `${key} ${id}`); }
});
test('the review names each player who comes in with the one he replaces, and taking one change back keeps the others', () => {
  const c = ctx(); let d = L.startDraft({ franchiseId: '0001', week: WEEK, slots: lineup() });
  d = L.stage(d, L.putPlayer(d.slots, 's6', '107', c).slots); d = L.stage(d, L.putPlayer(d.slots, 's13', '126', c).slots);
  const two = L.changePairs(d, c); assert.deepEqual(two.map((x) => [x.in, x.out]).sort(), [['107', '106'], ['126', '124']]);
  const back = L.undoChange(d.slots, two.find((x) => x.in === '107'), c); assert.equal(back.ok, true); assert.deepEqual(ids(back.slots).sort(), FULL.filter((x) => x !== '124').concat('126').sort());
  assert.deepEqual(L.changePairs(L.stage(d, back.slots), c).map((x) => [x.in, x.out]), [['126', '124']]);
  // a trade of place is no change, so there is nothing to review
  const same = L.stage(L.startDraft({ franchiseId: '0001', week: WEEK, slots: lineup() }), L.putPlayer(lineup(), 's6', '104', c).slots); assert.deepEqual(L.changePairs(same, c), []); assert.equal(L.countChanges(same), 0);
  // the man who would come back has kicked off since: the change can't be taken back, and it says so
  const late = L.undoChange(d.slots, two.find((x) => x.in === '107'), ctx({ submitted: ids(d.slots), set: { 106: { nflTeam: 'STA' } } })); assert.equal(late.ok, false); assert.ok(late.why.length > 8);
  assert.equal(L.undoChange(lineup(), two[0], c).code, 'gone');
});
