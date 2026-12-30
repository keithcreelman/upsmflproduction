// Decisions & Cap Plan: what a decision does is one sum everywhere, on all 12 teams; a sent move is Planned, Pending, Completed or Failed and never counted twice;
// a trade nobody has accepted is never in a team's cap; and every old address still opens something. No network, nothing is sent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { APP } from './lib/files.mjs';
import { readPinnedProjection } from '../scripts/lib/hosted_snapshot.mjs';
import { onPage, drawn, read } from './lib/planner_page.mjs';
import { league, MINE, OTHER } from './lib/planner_world.mjs';
import { officeTeam } from '../src/data/cap_team.js';
import { sub, known } from '../src/data/planner.js';
import { SIM_FRANCHISES } from '../src/data/sim_franchises.js';
import { shownFinder } from '../src/data/plan_done.js';
import { movedPage } from '../src/data/moved_pages.js';
import { sitePages } from '../src/data/site_pages.js';
import { pendingSends, pending, contractMark } from '../src/live/pending.js';
import { createStore } from '../src/core/store.js';
import { openDesk } from '../src/components/front_office/desk.js';
import { effectOf, moveOf, EffectTable } from '../src/components/front_office/effect.js';
import { optionsOf, executeOf, openDecision, KINDS } from '../src/components/front_office/decision.js';
import { byDeadline, statesOf, PlanSide } from '../src/components/front_office/decisions_page.js';
import { strengthOf, depthOf } from '../src/components/front_office/next_season_view.js';
import { bringTrade } from '../src/components/front_office/trade_plan.js';

const S = readPinnedProjection(APP), TEAMS = SIM_FRANCHISES.map((f) => f.id), same = (a, b, why) => assert.deepEqual(a, b, why);
const each = (fn) => onPage((said) => { for (const id of TEAMS) { const d = openDesk(S, officeTeam(S, id)); d.change(() => d.book.setMoves([])); fn(d, id, said); d.change(() => d.book.setMoves([])); } });

test('all 12 teams: what a decision says it does to the room is what the plan does with it, season by season', () => {
  let n = 0;
  each((d, id) => { for (const r of d.team.rows) { if (!d.terms(r.id)) continue; for (const o of optionsOf(d, r)) { if (!o.ok || o.k === 'rs') continue; const e = effectOf(d, o.move, o.before), x = d.withMoves([...o.before, o.move], { pk: {}, buys: [], cap: {} }); n++; assert.ok(e.ok, `${id} ${r.name} ${o.name}`); for (const k of d.shown) if (e.room[k][0] !== null) same(e.room[k], [d.none.room[k], x.room[k]], `${id} ${r.name} ${o.name} ${d.Y[k]}`); } } });
  assert.ok(n > 900, `${n} decisions compared`);
});
test('all 12 teams: the room before any plan is the league’s own figure, and a plan starts from it', () => {
  each((d, id) => {
    const mine = S.contracts.rows.filter((r) => r.franchiseId === id), paid = mine.reduce((a, r) => a + (r.rosterStatus === 'TAXI_SQUAD' ? 0 : r.rosterStatus === 'INJURED_RESERVE' ? r.currentSalary / 2 : r.currentSalary), 0), adjust = d.team.cap.adjustments;
    assert.ok(Math.abs(d.team.cap.room - (300000 - paid - adjust)) < 1, `${id}: ${d.team.cap.room} is not ${300000 - paid - adjust}`); same(d.x.room, d.none.room, `${id}: a plan with no moves changes nothing`);
  });
});
test('all 12 teams: every player with a contract is in Decisions once, and nobody has to choose anything', () => {
  each((d, id) => { const b = byDeadline(d), all = [...b.due.flatMap((g) => g.list.map((z) => z.r.id)), ...[b.tags, b.signed, b.none].flatMap((l) => l.map((z) => z.r.id)), ...b.unread.map((r) => r.id)]; same(all.sort(), d.team.rows.map((r) => r.id).sort(), id); assert.equal(d.x.items.length, 0); assert.ok(d.x.stop.every((t) => /^2027 is \$[\d,]+ over the cap or more\. The limit applies from the Free Agent Auction/.test(t)), `${id}: ${d.x.stop}`); });
});
test('Execute says why when a move can’t be sent, and never needs the move to be planned first', () => {
  const people = [{ id: '1', pos: 'WR', type: 'Vet-FAA', left: [20000, 20000] }, { id: '2', pos: 'RB', type: 'Vet-WW', left: [5000], got: { kind: 'blindBid', on: '2026-12-09T09:00:00-05:00' } }];
  onPage(() => { const s = league(people), d = openDesk(s, officeTeam(s, MINE)), r = (id) => d.team.rows.find((x) => x.id === id), of = (id, k, at) => optionsOf(d, r(id)).find((o) => o.k === k && (at === undefined || (o.move.at ?? 'now') === at)); d.change(() => d.book.setMoves([]));
    const cut = executeOf(d, r('1'), of('1', 'cut', 'now')); same([cut.id, cut.args.playerId, cut.args.move], ['roster_move', '1', 'drop']); assert.equal(d.book.plan.moves.length, 0);
    assert.match(executeOf(d, r('1'), of('1', 'cut', 'end')).why, /opens when contracts roll over to 2027/);
    const mym = executeOf(d, r('2'), of('2', 'mym')); assert.equal(mym.id, 'mym');
    // a send that isn't settled holds back another contract move for him, never a cut and never anybody else
    const sent = pending.begin(MINE, { key: 'k', action: 'mym', playerId: '2', title: 'MYM', was: 'x' }); pending.end(MINE, sent, 'no_answer');
    try { assert.match(executeOf(d, r('2'), of('2', 'mym')).why, /is pending\. It has to be settled first/); assert.equal(executeOf(d, r('2'), of('2', 'cut')).id, 'roster_move'); assert.equal(executeOf(d, r('1'), of('1', 'cut', 'now')).id, 'roster_move'); } finally { pending.end(MINE, sent, 'refused'); }
    assert.match(executeOf(d, { ...r('1'), franchiseId: OTHER }, of('1', 'cut', 'now')).why, /Only this team’s owner/); });
});
test('one send, one state: pending holds until MFL shows a different contract, then it is completed; a refusal leaves nothing behind', () => {
  let t = 1e12; const kept = new Map(), p = pendingSends({ store: createStore({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) }), now: () => t }), was = contractMark({ salary: 5000, years: 1, type: 'Vet-WW', special: '' }), send = (action, playerId = '2') => p.begin(MINE, { key: `${action}:${playerId}`, action, playerId, was });
  const a = send('mym'); assert.equal(p.inTheWay(MINE, { key: 'mym:2', action: 'mym', playerId: '2' }).id, a, 'pressed twice'); assert.equal(p.inTheWay(MINE, { key: 'extension:2', action: 'extension', playerId: '2' }), null, 'only the same thing while it is being sent');
  p.end(MINE, a, 'no_answer'); assert.equal(p.list(MINE)[0].state, 'pending'); for (const action of ['mym', 'extension', 'restructure', 'tag']) assert.equal(p.inTheWay(MINE, { key: `${action}:2`, action, playerId: '2' })?.id, a, action);
  assert.equal(p.inTheWay(MINE, { key: 'roster_move:2', action: 'roster_move', playerId: '2' }), null, 'he can still be cut or traded'); assert.equal(p.inTheWay(MINE, { key: 'mym:3', action: 'mym', playerId: '3' }), null); assert.equal(p.list(OTHER).length, 0, 'nobody else’s');
  assert.equal(p.settle(MINE, () => was), false); assert.equal(p.settle(MINE, () => null), false, 'not known is not a change'); assert.equal(p.settle(MINE, () => contractMark({ salary: 5000, years: 3, type: 'Vet-MYM', special: '' })), true); assert.equal(p.list(MINE)[0].state, 'completed');
  const b = send('extension', '5'); p.end(MINE, b, 'refused'); assert.equal(p.list(MINE).some((r) => r.id === b), false);
  const c = send('tag', '6'); assert.equal(p.list(MINE).find((r) => r.id === c).state, 'sending'); t += 4 * 60 * 1000; assert.equal(p.list(MINE).find((r) => r.id === c).state, 'pending', 'the page closed while it was sending');
});
test('a completed move is not added on top of the contract the league now shows', () => {
  const ext = { k: 'ext', id: '1', years: 2, was: [0, -30000, -30000, 0], since: 1000 }, find = (years, sends = []) => shownFinder({ yearsOf: () => years, sends, now: 5000 });
  assert.equal(find([20000])(ext), null, 'not on the contract yet'); assert.ok(find([20000, 30000, 30000])(ext), 'both years are there'); assert.equal(find(null)(ext), null);
  const done = [{ state: 'completed', action: 'tag', playerId: '1', doneAt: 2000 }]; assert.ok(find([49000], done)({ k: 'tag', id: '1', since: 1000 })); assert.equal(find([49000], done)({ k: 'tag', id: '1', since: 3000 }), null, 'planned after that one was completed'); assert.equal(find([49000], [{ ...done[0], state: 'pending' }])({ k: 'tag', id: '1', since: 1000 }), null);
  // on the page: the same plan before and after MFL shows it leaves the same room, and the line reads Completed
  onPage(() => {
    const got = { kind: 'blindBid', on: '2026-12-09T09:00:00-05:00' }, open = (left, type) => { const s = league([{ id: '2', pos: 'RB', type, left, got }]); return openDesk(s, officeTeam(s, MINE)); }, d = open([5000], 'Vet-WW'); d.change(() => d.book.setMoves([])); d.toggle({ k: 'mym', id: '2', years: 3 }); assert.equal(d.x.items[0].ok, true); const planned = d.x.room; same(statesOf(d).planned.map((r) => r.z.m.id), ['2']);
    const after = open([5000, 5000, 5000], 'Vet-MYM'); same(after.none.room, planned); same(after.x.room, planned, 'counted once'); const s = statesOf(after); same([s.planned.length, s.waiting.length, s.completed.length], [0, 0, 1]); assert.match(read(PlanSide(after)), /Completed 1/); after.change(() => after.book.setMoves([]));
  });
});
test('the last step shows salaries by season, the room before and after, the penalty and the limits', () => {
  each((d, id) => { const r = d.team.rows.find((x) => S.contracts.rows.some((c) => c.playerId === x.id && c.rosterStatus === 'ROSTER') && optionsOf(d, x).some((o) => o.k === 'cut' && o.ok)); const box = drawn(EffectTable(d, moveOf('roster_move', { playerId: r.id, move: 'drop' }))), text = box.textContent, e = effectOf(d, { k: 'cut', id: r.id }); for (const word of ['Contract now', 'Contract after', 'Cap room now', 'Cap room after', 'Cut penalty', 'Active roster']) assert.ok(text.includes(word), `${id}: ${word}`); assert.ok(text.includes(String(d.team.season)) && text.includes(String(d.next))); assert.ok(known(e.penalty) || Array.isArray(e.penalty)); assert.doesNotMatch(text, /undefined|NaN/); });
  assert.equal(moveOf('lineup', {}), null); assert.equal(moveOf('roster_move', { playerId: '1', move: 'to_ir' }), null);
});
test('a trade isn’t part of a plan: the War Room’s button saves none, and the page it leads to says where the trade is', () => {
  onPage(() => { const s = league([{ id: '1', pos: 'WR', type: 'Vet-FAA', left: [20000, 20000] }]), d = openDesk(s, officeTeam(s, MINE)); d.change(() => d.book.setMoves([])); const before = d.x.room; bringTrade(MINE, { k: 'trade', fid: OTHER, out: ['1'], in: [], po: [], pi: [], cs: 0, cg: 0 }); const now = openDesk(s, officeTeam(s, MINE)); same(now.x.room, before); assert.equal(now.book.plan.moves.length, 0); });
  assert.equal(movedPage('#/front-office/cap-plan/trade'), '#/front-office/decisions-and-cap-plan/trade');
});
test('every old address opens the same thing in its new place, and none leads to a page that moved again', () => {
  const PLAN = '#/front-office/decisions-and-cap-plan', want = { '#/front-office/cap-plan': PLAN, '#/front-office/cap-plan/saved': `${PLAN}/saved`, '#/front-office/cap-plan/compare': `${PLAN}/compare`, '#/front-office/cap-plan/dates': `${PLAN}/dates`, '#/front-office/cap-plan/teams': '#/players/contracts/teams', '#/front-office/contract-actions': PLAN, '#/front-office/contract-actions/tags/league': '#/players/contracts/tags', '#/front-office/contract-actions/restructure': `${PLAN}/restructure`, '#/front-office/draft-picks': '#/rookie-draft/my-picks', '#/front-office/roster-and-contracts': '#/front-office/roster' };
  for (const [from, to] of Object.entries(want)) { assert.equal(movedPage(from), to, from); assert.equal(movedPage(to), null, to); } for (const [slug] of KINDS) assert.equal(movedPage(`${PLAN}/${slug}`), null); for (const p of sitePages([])) assert.equal(movedPage(p.href), null, `search leads straight to ${p.href}`);
  assert.equal(typeof openDecision, 'function');
});
test('coverage and strength are different figures: one counts contracts, the other counts startable games', () => {
  each((d, id) => { for (const row of depthOf(d)) { const g = strengthOf(row, d.index); if (!row.signed.length) assert.equal(g, null, `${id} ${row.pos}: nobody signed has no strength, never 0%`); else if (g) assert.ok(g.share >= 0 && g.share <= 100 && g.games > 0); } });
});
