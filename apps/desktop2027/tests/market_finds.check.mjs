// Market's questions, what a low-cost multi-year contract would come to, and which waiting rules apply. Expected dollars are worked out by hand from the league rules
// (league_context_v1.md §C3 and §D1: 75% guaranteed less what is earned; $4,000 or less in all costs a flat $1,000 with more than one year left and nothing in the last).
import test from 'node:test';
import assert from 'node:assert/strict';
import { APP } from './lib/files.mjs';
import { readPinnedProjection } from '../scripts/lib/hosted_snapshot.mjs';
import { onPage, drawn, leagueSays } from './lib/planner_page.mjs';
import { MINE } from './lib/planner_world.mjs';
import { playerIndex } from '../src/data/player_index.js';
import { mymCase, capBySeason, winningBids, mymUntil, mymWait, bidOk } from '../src/data/mym_math.js';
import { cutCost } from '../src/data/cap_cut.js';
import { firstRunFor, runAfter } from '../src/data/market_facts.js';
import { DIP, RISE, aheadOut, dipOf, isAway, isOut, nextUp } from '../src/data/market_finds.js';
import { startersAWeek } from '../src/data/starter_level.js';
import { BOTH_SIDES, FINDS, LISTS, PROPOSED, QUESTIONS, YOUNG, findFacts } from '../src/components/market/finds.js';
import { DataTable } from '../src/components/table/table.js';
import { MymPanel } from '../src/components/market/mym_panel.js';
import { PLAYS } from '../src/components/front_office/roster_presets.js';
import { depthPlaces, depthRows } from '../src/live/player_reads.js';

const S = readPinnedProjection(APP), index = playerIndex(S), costs = (bid, years, startWeek = 17) => mymCase({ bid, years, season: 2026, startWeek }).cuts.map((c) => c.cost), tidy = (p) => drawn(p).textContent.replace(/\s+/g, ' ');
const RUN = Date.parse('2026-12-31T14:00:00Z') / 1000;   // Thursday, December 31, 2026, 9:00 AM ET: Week 17

test('the flat charge stops at $4,000 for the whole contract, not at a $4,000 salary', () => {
  assert.deepEqual(costs(1000, 2), [1000, 0, 0]); assert.deepEqual(costs(1000, 3), [1000, 1000, 1000, 0, 0]); assert.deepEqual(costs(2000, 2), [1000, 0, 0], '$4,000 in all is still flat');
  assert.deepEqual(costs(2000, 3), [4500, 2500, 1559, 500, 0], '$6,000 in all: $4,500 guaranteed, $2,000 earned by summer, 8 of 17 weeks of the next $2,000 by Week 8');
  assert.deepEqual(costs(3000, 2), [4500, 1500, 88]); assert.deepEqual(costs(4000, 2), [6000, 2000, 118]); assert.deepEqual(costs(4000, 1), [0], 'a one-year pickup under $5,000 is free to cut'); assert.deepEqual(costs(5000, 1), [3750]);
});
test('what is earned already comes off: a $25,000 pickup in Week 5 cut after Week 9 has earned 5 of 13 weeks', () => {
  const c = mymCase({ bid: 25000, years: 1, season: 2026, startWeek: 5 }); assert.equal(c.guaranteed, 18750); assert.equal(c.cuts[0].earned, 0, 'cut right away, nothing is earned');
  assert.equal(cutCost({ contractStatus: 'Vet-WW', currentSalary: 25000, tcv: 25000, term: 1, remainingYears: 1, salarySchedule: [25000] }, { completedWeeks: 9, startWeek: 5, taxi: false }).cost, 9135, 'the worked example in §D1');
});
test('salary, whole contract and guarantee are three different figures, and a cut lands on the season the rules say', () => {
  const c = mymCase({ bid: 3000, years: 3, season: 2026, startWeek: 17 }); assert.deepEqual([c.salary, c.total, c.guaranteed, c.small], [3000, 9000, 6750, false]); assert.deepEqual(c.seasons, [2026, 2027, 2028]);
  assert.deepEqual(c.cuts.map((x) => [x.key, x.season]), [['soon', 2027], ['summer', 2027], ['mid1', 2028], ['summer2', 2028], ['mid2', 2029]]);
  assert.deepEqual(capBySeason(c).map((x) => [x.season, x.all]), [[2026, 3000], [2027, 3000], [2028, 3000]]); assert.deepEqual(capBySeason(c, c.cuts[1]).map((x) => [x.season, x.salary, x.penalty]), [[2026, 3000, 0], [2027, 0, 3750], [2028, 0, 0]]);
  assert.equal(mymCase({ bid: 1000, years: 3, season: 2026, startWeek: 17 }).guaranteed, null, 'a flat charge is not called a guarantee');
});
test('a bid nobody can make has no answer', () => {
  for (const bid of [0, 500, 1500, -1000, NaN, null, '2000']) { assert.equal(bidOk(bid), false, String(bid)); assert.equal(mymCase({ bid, years: 2, season: 2026, startWeek: 17 }), null); }
  assert.equal(mymCase({ bid: 1000, years: 4, season: 2026, startWeek: 17 }), null); assert.equal(mymCase({ bid: 1000, years: 2, season: 2026, startWeek: 18 }), null, 'after the season nobody can be picked up');
});
test('winning bids are what was paid: a middle and a range, and nothing where nobody paid', () => {
  const p = (pos, ...a) => ({ pos, moves: a.map((amount) => ({ side: 'added', kind: 'blindBid', amount })) }), made = { players: [p('RB', 1000, 5000), p('RB', 3000), p('RB', 2000), { pos: 'RB', moves: [{ side: 'added', kind: 'freeAgent', amount: 9000 }, { side: 'removed', kind: 'blindBid', amount: 8000 }] }] };
  assert.deepEqual(winningBids(made, 'RB'), { bids: 4, middle: 2500, low: 1000, high: 5000 }); assert.equal(winningBids(made, 'QB'), null); assert.equal(mymUntil(RUN), Date.parse('2027-01-14T14:00:00Z') / 1000);
});
test('a team that let him go waits one full run, and only while that run is still ahead', () => {
  const gone = (at, franchiseId = '0008', kind = 'waiver') => ({ moves: [{ side: 'removed', kind, at, franchiseId }] }), late = Date.parse('2026-12-30T20:00:00Z') / 1000, early = Date.parse('2026-11-26T14:00:00Z') / 1000;
  assert.equal(firstRunFor(late), Date.parse('2027-01-01T14:00:00Z') / 1000, 'less than 24 hours before Thursday’s run, so Friday’s'); assert.equal(mymWait(gone(late), '0008', RUN), firstRunFor(late)); assert.equal(mymWait(gone(late), '0008', firstRunFor(late)), firstRunFor(late), 'the run he clears in is not one that counts');
  assert.equal(mymWait(gone(late), '0008', runAfter(firstRunFor(late))), null, 'the run after it does'); assert.equal(mymWait(gone(early), '0008', RUN), null, 'he has been through many'); assert.equal(mymWait(gone(late), '0003', RUN), null, 'another team’s drop holds nobody else back'); assert.equal(mymWait(gone(late, '0008', 'trade'), '0008', RUN), null, 'a trade is not a drop'); assert.equal(mymWait({ moves: [] }, '0008', RUN), null);
});

const P = (id, more = {}) => ({ id, pos: 'RB', team: 'AAA', injury: null, projected: null, franchiseId: null, rosterStatus: null, ...more }), role = (season, team = 'AAA') => ({ season, team, now: null, before: null });
test('who is out ahead of him: same position and NFL team, listed out, and a bigger part than his', () => {
  const list = [P('1'), P('2', { injury: { status: 'Out' } }), P('3', { injury: { status: 'Questionable' } }), P('4', { injury: { status: 'IR' }, pos: 'WR' }), P('5', { injury: { status: 'IR' } }), P('6', { injury: { status: 'Out' }, team: 'BBB' }), P('7', { injury: { status: 'Out' } })], part = { 1: 5, 2: 12, 3: 20, 4: 9, 5: 15, 6: 30, 7: 2 };
  const f = aheadOut({ players: list }, (p) => role(part[p.id], p.id === '6' ? 'BBB' : 'AAA')); assert.deepEqual(f(list[0]).map((x) => [x.player.id, x.part]), [['5', 15], ['2', 12]], 'biggest first; questionable, another position, another team and a smaller part are left out'); assert.deepEqual(f(list[1]), [], 'he is out himself');
  assert.deepEqual(aheadOut({ players: list }, null)(list[0]), [], 'no box scores, nobody named'); const moved = aheadOut({ players: list }, (p) => role(part[p.id], p.id === '5' ? 'CCC' : 'AAA')); assert.deepEqual(moved(list[0]).map((x) => x.player.id), ['2'], 'a part he had on another NFL team says nothing about this one');
  assert.equal(isOut(P('1', { injury: { status: 'Questionable' } })), false); assert.equal(isOut(P('1')), false);
});
test('a confirmed place on the depth chart is told apart from a chance a teammate’s injury may open', () => {
  const out = { injury: { status: 'Out' } }, list = [P('1', { pos: 'WR' }), P('2', { pos: 'WR', ...out }), P('3', { pos: 'WR' }), P('4', { pos: 'WR' })], part = { 1: 4, 2: 9, 3: 2, 4: 12 }, roles = (p) => role(part[p.id]);
  const rows = [{ team: 'AAA', slot: 'WR1', ids: ['4'] }, { team: 'AAA', slot: 'WR2', ids: ['1', '2'] }, { team: 'AAA', slot: 'WR3', ids: ['2', '3'] }], f = nextUp({ players: list }, roles, rows);
  const one = f(list[0]), three = f(list[2]); assert.deepEqual([one.listed, one.place, one.slot, one.missing.map((x) => x.player.id)], [true, 1, 'WR2', ['2']], 'the chart has him first'); assert.deepEqual([three.listed, three.place], [false, 2], 'second is a chance, not a promotion'); assert.equal(f(list[3]), null, 'nobody with a bigger part is out');
  const fb = nextUp({ players: list }, roles, [{ team: 'AAA', slot: 'FB', ids: ['1'] }, { team: 'AAA', slot: 'WR2', ids: ['4', '1'] }])(list[0]); assert.equal(fb.listed, false, 'first at fullback isn’t the job that opened'); assert.equal(fb.slot, 'WR2', 'his place for the open job is the one shown');
  const blind = nextUp({ players: list }, roles, null)(list[0]); assert.equal(blind.listed, false, 'without a chart nobody is called a starter'); assert.equal(blind.missing.length, 1);
  assert.equal(isAway(P('1', { injury: { status: 'IR' } })), true); assert.equal(isAway(P('1', out)), false, 'out this week can be back next week');
});
test('buy low keeps established starters who are down while their chances held, and nobody whose chances aren’t counted', () => {
  const line = startersAWeek(index).RB, pool = index.players.filter((p) => p.pos === 'RB' && p.ppgRank?.rank <= line), held = () => ({ before: 10, now: 9, season: 10 }), fell = () => ({ before: 10, now: 8.9, season: 10 }), found = pool.filter((p) => dipOf(p, index, held)); assert.ok(found.length > 0 && found.length < pool.length);
  for (const p of found) { const played = p.counted.slice(0, index.regularThrough), d = dipOf(p, index, held); assert.ok(d.lately <= DIP.points * d.before + 1e-9 && played.length > 0); assert.equal(dipOf(p, index, fell), null, 'his chances fell too'); assert.equal(dipOf(p, index, null), null); }
  assert.equal(index.players.filter((p) => ['DL', 'LB', 'DB'].includes(p.pos)).some((p) => dipOf(p, index, held)), false); assert.equal(index.players.filter((p) => p.pos === 'RB' && !(p.ppgRank?.rank <= line)).some((p) => dipOf(p, index, held)), false);
});
test('a depth chart gives his place at his own position before any return job', () => {
  const at = (...rows) => ({ ok: true, teams: { AAA: [{ rows: rows.map(([slot, ...ids]) => ({ slot, players: ids.map((mfl) => ({ mfl })) })) }] } });
  assert.deepEqual([...depthPlaces(at(['KR', '1'], ['RB', '9', '8', '1'], ['PR', '2']), ['1', '2'])], [['1', { slot: 'RB', place: 3 }], ['2', { slot: 'PR', place: 1 }]]); assert.deepEqual(depthPlaces(at(['RB', '8', '1'], ['KR', '1']), ['1']).get('1'), { slot: 'RB', place: 2 }); assert.equal(depthPlaces({ ok: false }, ['1']), null);
  assert.deepEqual(depthRows(at(['KR', '1'], ['RB', '9', '8'])), [{ team: 'AAA', slot: 'RB', ids: ['9', '8'] }], 'a return job is no place in the offense');
});

test('each list keeps players by its own rule, and none of them has a score made of several figures', () => {
  const f = findFacts({ snapshot: S, index, franchiseId: MINE, roles: null, onNews() {} }); f.start(index.players); const kept = (view) => index.players.filter((p) => f.keep(view, p));
  assert.ok(kept('mym').length > 100 && kept('mym').every((p) => p.games >= 7 && p.team), 'seven games and an NFL team'); assert.ok(kept('perf').every((p) => p.games >= 7)); for (const v of ['increase', 'out']) assert.equal(kept(v).length, 0, `${v} needs box scores and says nothing without them`);
  assert.equal(kept('now').length, 0, 'without a schedule there is no week to name, so nobody is listed'); assert.equal(f.aboutWeek().games, 'none'); assert.equal(kept('front').length, 0, 'without a depth chart nobody is called a starter');
  for (const [k, v] of Object.entries(FINDS)) { const all = f.columns('all'), at = (cols) => (cols === v.defense ? ['DL', 'LB', 'DB'] : v.positions).map((p) => f.columns(p)); assert.ok([...QUESTIONS, ...LISTS].some(([q]) => q === k)); for (const cols of [v.cols, v.defense].filter(Boolean)) { for (const c of cols) assert.ok(all.has(c) || at(cols).some((x) => x.has(c)) || ['ppg', 'rank', 'recentPPG', 'now', 'share', ...PLAYS].includes(c), `${k}: ${c}`); assert.ok(cols.includes(v.sort), `${k} starts in the order of a column it shows`); } assert.doesNotMatch(v.about, /score of|best bet|should/i); }
  assert.deepEqual([...PROPOSED].sort(), ['front', 'increase', 'now', 'out', 'young']); assert.ok(![...QUESTIONS, ...LISTS].some(([, name]) => /buy low/i.test(name)), 'players on other rosters are not among the free agents');
});
test('a growing role is the rise and not the size: a busy player whose part is steady is left out', () => onPage(() => {
  const free = index.players.filter((p) => !p.franchiseId && p.pos === 'WR' && !p.injury).slice(0, 5), given = new Map([[free[0].id, [3, 7]], [free[1].id, [11, 11.4]], [free[2].id, [2, 2 + RISE.least]], [free[3].id, [2, 8]], [free[4].id, [null, 6]]]);
  const roles = (p) => { const [before, now] = given.get(p.id) ?? [null, null]; return { before, now, change: before === null || now === null ? null : now - before, nowGames: p.id === free[3].id ? 1 : 3, season: now, team: p.team, hits: null, passes: null }; }, f = findFacts({ snapshot: S, index, franchiseId: MINE, roles, onNews() {} }); f.start(index.players);
  assert.deepEqual(index.players.filter((p) => f.keep('increase', p)).map((p) => p.id).sort(), [free[0].id, free[2].id].sort(), 'the steady one, one game, and no earlier games are left out'); assert.equal(FINDS.increase.sort, 'change'); assert.deepEqual(Object.keys(BOTH_SIDES), ['increase', 'out']);
  assert.match(tidy(f.columns('WR').get('change').render(free[0])), /\+4\.0 a game ?3\.0 to 7\.0 targets and carries/);
}));
test('the age limit is the owner’s to set, and it is a filter, not a grade', () => { assert.ok(YOUNG.from < YOUNG.age && YOUNG.age < YOUNG.to); assert.match(FINDS.young.why, /filter here, not a grade/); for (const c of ['age', 'exp', 'draft', 'change', 'ppg', 'stw']) assert.ok(FINDS.young.cols.includes(c), c); });
test('the contract panel shows every figure apart, says what isn’t known, and has nothing that sends', () => onPage(() => {
  leagueSays({ used: null }); const make = () => tidy(MymPanel({ index, franchiseId: MINE, run: RUN, positions: () => new Set(['RB', 'DL']) }).node), text = make();
  for (const w of ['2 years $2,000, free to cut before the 2027 auction', '3 years $3,000, $1,000 to cut before the 2027 auction', 'A what-if', 'A one-year contract at your bid', 'Only once the league records the MYM', 'Salary each year', 'Whole contract', 'Guaranteed', 'What others paid, not what he would cost', 'How many this team has left isn’t known here', 'The league checks both then', 'until Thu Jan 14']) assert.ok(text.includes(w), w); assert.doesNotMatch(text, /eligible|\[object|undefined|NaN/);
  leagueSays({ used: 3 }); assert.match(make(), /Used so far: 3 of 4\./); leagueSays({ used: null });
  const node = drawn(MymPanel({ index, franchiseId: MINE, run: RUN, positions: () => new Set(['RB']) }).node); assert.equal(node.all((p) => p.tagName === 'BUTTON' && /bid|send|submit|make/i.test(p.textContent)).length, 0); assert.match(tidy(MymPanel({ index, franchiseId: MINE, run: null, positions: () => new Set() }).node), /Bidding is over for 2026/);
}));
test('Next man up keeps listed starters above possible ones after the table puts the list in order', () => onPage(() => {
  const rows = [{ n: 'possible, high', v: 9 }, { n: 'starter, low', v: 2, s: 1 }, { n: 'possible, none', v: null }, { n: 'starter, high', v: 5, s: 1 }], columns = [{ key: 'n', label: 'Player', id0: true, render: (r) => r.n }, { key: 'v', label: 'Projected', num: true, sortable: true, sortValue: (r) => r.v, render: (r) => String(r.v) }];
  const order = (more) => drawn(DataTable({ caption: 'x', columns, rows, sort: { key: 'v', dir: 'desc' }, ...more })).all((x) => x.tagName === 'TR').slice(1).map((r) => r.textContent.replace(/[\d.]*$|null$/, ''));
  assert.deepEqual(order({ first: (r) => (r.s ? 0 : 1) }), ['starter, high', 'starter, low', 'possible, high', 'possible, none']);
  assert.deepEqual(order({}), ['possible, high', 'starter, high', 'starter, low', 'possible, none'], 'no other table changes');
}));
