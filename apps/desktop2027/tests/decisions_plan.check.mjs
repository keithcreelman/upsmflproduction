// Decisions & Cap Plan: what a decision does is one sum everywhere, on all 12 teams; a sent move is Planned, Pending, Completed or Failed and never counted twice;
// a trade nobody has accepted is never in a team's cap; and every old address still opens something. No network, nothing is sent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { APP } from './lib/files.mjs';
import { readPinnedProjection } from '../scripts/lib/hosted_snapshot.mjs';
import { onPage, drawn, read } from './lib/planner_page.mjs';
import { league, MINE, OTHER } from './lib/planner_world.mjs';
import { officeTeam } from '../src/data/cap_team.js';
import { add, sub, known } from '../src/data/planner.js';
import { SIM_FRANCHISES } from '../src/data/sim_franchises.js';
import { shownFinder } from '../src/data/plan_done.js';
import { movedPage } from '../src/data/moved_pages.js';
import { sitePages } from '../src/data/site_pages.js';
import { pendingSends, contractMark } from '../src/live/pending.js';
import { createStore, store as browserStore } from '../src/core/store.js';
import { tagChoices } from '../src/data/tag_choice.js';
import { openDesk } from '../src/components/front_office/desk.js';
import { effectOf, moveOf, EffectTable, atReview } from '../src/components/front_office/effect.js';
import { optionsOf, executeOf, openDecision, KINDS } from '../src/components/front_office/decision.js';
import { byDeadline, statesOf, PlanSide, DecisionsTab } from '../src/components/front_office/decisions_page.js';
import { strengthOf, depthOf } from '../src/components/front_office/next_season_view.js';
import { currentDraft, keepDraft, savedDrafts, removeSaved, blank } from '../src/components/market/trade_drafts.js';
import { setWhose } from '../src/core/whose.js';
import { fromPlan } from '../src/data/trade_core.js';
import { rolled, turned } from './lib/rolled_league.mjs';
import { bringTrade, openIt } from '../src/components/front_office/trade_plan.js';

import { SeasonNote, SeasonChecks } from '../src/components/front_office/season_note.js';
import { h } from '../src/lib/dom.js';

const ROLLED = await turned(rolled()), S = readPinnedProjection(APP), TEAMS = SIM_FRANCHISES.map((f) => f.id), same = (a, b, why) => assert.deepEqual(a, b, why);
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
    // a send that isn't settled holds back another contract move for him and a cut, and never anybody else
    browserStore.set(`sends.${MINE}`, [{ id: 'k', key: 'k', action: 'mym', playerId: '2', title: 'MYM', was: 'x', at: Date.now(), state: 'pending' }]);
    try { assert.match(executeOf(d, r('2'), of('2', 'mym')).why, /is pending\. MFL has to show how it ended first/); assert.match(executeOf(d, r('2'), of('2', 'cut')).why, /is pending/); assert.equal(executeOf(d, r('1'), of('1', 'cut', 'now')).id, 'roster_move'); } finally { browserStore.remove(`sends.${MINE}`); }
    assert.match(executeOf(d, { ...r('1'), franchiseId: OTHER }, of('1', 'cut', 'now')).why, /Only this team’s owner/); });
});
test('one send, one state: pending holds back his contracts and a cut, never his place; a refusal leaves nothing behind', () => {
  let t = 1e12; const kept = new Map(), p = pendingSends({ store: createStore({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) }), now: () => t }), was = contractMark({ salary: 5000, years: 1, type: 'Vet-WW', special: '' }), send = (action, playerId = '2') => p.begin(MINE, { key: `${action}:${playerId}`, action, playerId, was });
  const a = send('mym'); assert.equal(p.inTheWay(MINE, { key: 'mym:2', action: 'mym', playerId: '2' }).id, a, 'pressed twice'); assert.equal(p.inTheWay(MINE, { key: 'extension:2', action: 'extension', playerId: '2' })?.id, a, 'another contract waits as soon as one is on its way');
  p.end(MINE, a, 'no_answer'); assert.equal(p.list(MINE)[0].state, 'pending'); for (const action of ['mym', 'extension', 'restructure', 'tag']) assert.equal(p.inTheWay(MINE, { key: `${action}:2`, action, playerId: '2' })?.id, a, action);
  assert.equal(p.inTheWay(MINE, { action: 'roster_move', move: 'drop', playerId: '2' })?.id, a, 'a cut waits'); assert.equal(p.inTheWay(MINE, { action: 'roster_move', move: 'to_ir', playerId: '2' }), null, 'he can still be moved to injured reserve'); assert.equal(p.inTheWay(MINE, { action: 'lineup', playerId: '2' }), null); assert.equal(p.inTheWay(MINE, { key: 'mym:3', action: 'mym', playerId: '3' }), null); assert.equal(p.list(OTHER).length, 0, 'nobody else’s');
  p.dismiss(MINE, a); assert.equal(p.list(MINE).length, 1, 'nobody clears one by saying so');
  const b = send('extension', '5'); p.end(MINE, b, 'refused'); assert.equal(p.list(MINE).some((r) => r.id === b), false);
  const c = send('tag', '6'); assert.equal(p.list(MINE).find((r) => r.id === c).state, 'sending'); t += 4 * 60 * 1000; assert.equal(p.list(MINE).find((r) => r.id === c).state, 'pending', 'the page closed while it was sending');
});
test('Completed means MFL shows the terms that were sent, on this team; anything else is never called completed', () => {
  let reads = Date.now(); const kept = new Map(), p = pendingSends({ store: createStore({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) }) }), CON = (years, k) => ({ salary: k[k.length - years] * 1000, years, type: 'Vet-MYM', special: `CL ${k.length}| TCV ${k.reduce((a, b) => a + b, 0)}K| AAV ${k[0]}K| ${k.map((v, i) => `Y${i + 1}-${v}K`).join(', ')}` });
  const model = (c, franchiseId = MINE, status = 'active') => ({ season: '2026', teams: [{ id: MINE, players: [{}] }], byId: c ? { 2: { ...c, franchiseId, status } } : {} }), was = CON(1, [5]), lines = ['2026: $5,000', '2027: $5,000', '2028: $5,000', 'Total $15,000, guaranteed $11,250'];
  const clean = () => kept.clear(), mym = () => { clean(); const id = p.begin(MINE, { key: 'k', action: 'mym', playerId: '2', title: 'MYM', lines, was: contractMark(was) }); p.end(MINE, id, 'not_confirmed'); }, now = (m) => { p.settle(MINE, m, reads += 6 * 60 * 1000); return p.list(MINE).map((r) => r.state); };
  mym(); same(now(null), ['pending']); same(now({ ...model(null), teams: [] }), ['pending'], 'not read is not a change'); same(now(model(was)), ['pending']); same(now(model(CON(2, [5, 5]))), ['pending'], 'another contract than the one sent'); same(now(model(CON(3, [5, 5, 5]))), ['completed']);
  mym(); same(now(model(null)), ['pending'], 'missing from one read'); same(now(model(CON(3, [5, 5, 5]), OTHER)), [], 'on another team: let go, and never called completed');
  const move = (to) => { clean(); p.end(MINE, p.begin(MINE, { key: 'k', action: 'roster_move', playerId: '2', title: 'Move', move: to }), 'not_confirmed'); };
  move('drop'); same(now(model(was)), ['pending']); same(now(model(null)), ['pending'], 'one read may be missing him'); same(now(model(null)), ['completed']); move('to_ir'); same(now(model(was)), ['pending']); same(now(model(was, MINE, 'ir')), ['completed']); move('to_ir'); same(now(model(null)), ['pending']); move('drop'); same(now(model(was, OTHER)), [], 'on another team: let go, and never called completed');
});
test('the last step has one cut penalty: the league’s, in the line and in the room', () => {
  onPage(() => { const s = league([{ id: '1', pos: 'WR', type: 'Vet-FAA', left: [20000, 20000] }]), d = openDesk(s, officeTeam(s, MINE)); d.change(() => d.book.setMoves([])); const e = effectOf(d, { k: 'cut', id: '1' }); assert.ok(known(e.penalty) && e.penalty > 0);
    const at = (lines) => atReview(d, e, lines), more = at([`Cap charge: $${(e.penalty + 1000).toLocaleString('en-US')}, 2027 season.`]); same(more.penalty, e.penalty + 1000); same(more.room[1][1], sub(e.room[1][1], 1000)); same(more.room[0], e.room[0]);
    const none = at(['No cap charge.']); assert.equal(none.penalty, 0); same(none.room[1][1], sub(e.room[1][1], -e.penalty)); same(at([]).penalty, e.penalty); });
  // a penalty not known here: the room is what it would be at no penalty, less the league's charge. Before and after the roll, on all 12 teams and wherever he is
  let n = 0; for (const T of [S, ROLLED]) onPage(() => { for (const id of TEAMS) { const d = openDesk(T, officeTeam(T, id)); d.change(() => d.book.setMoves([])); for (const r of d.team.rows) { if (!d.terms(r.id)) continue; const e = effectOf(d, { k: 'cut', id: r.id }); if (!e?.ok || known(e.penalty) || !known(e.room[1][0])) continue; n++;
    const counts = r.status === 'taxi' && d.E.cur ? 0 : r.status === 'ir' && d.E.cur ? e.now[1] / 2 : r.status === 'taxi' ? 0 : e.now[1] ?? 0; same(atReview(d, e, ['No cap charge.']).room[1][1], add(e.room[1][0], counts), `${id} ${r.name} ${r.status}`); } } }); assert.ok(n > 40, `${n} unknown penalties`);
});
test('an old tag choice never replaces a planned move, and one that doesn’t fit is kept and said', () => {
  onPage(() => { const s = league([{ id: '1', pos: 'WR', type: 'Vet-FAA', left: [20000] }]), d = openDesk(s, officeTeam(s, MINE)); d.change(() => d.book.setMoves([{ k: 'cut', id: '1' }])); const old = tagChoices(browserStore, MINE, d.next); old.choose('offense', '1');
    const box = drawn(DecisionsTab(d, 'plan', { refresh() {} })); same(d.book.plan.moves.map((m) => m.k), ['cut']); assert.match(box.textContent, /An earlier tag choice isn’t in this plan/); assert.equal(old.get().offense?.id, '1'); old.clear('offense'); d.change(() => d.book.setMoves([])); });
});
test('a trade saved in an old plan is listed with its teams and players, opens in the War Room, and counts for nothing', () => {
  onPage(() => { const s = league([{ id: '1', pos: 'WR', type: 'Vet-FAA', left: [20000, 20000] }, { id: '7', pos: 'RB', type: 'Vet-FAA', left: [9000], fid: OTHER }]), d = openDesk(s, officeTeam(s, MINE)), t = { k: 'trade', tid: 'x', fid: OTHER, out: ['1'], in: ['7'], po: [], pi: [], cs: 0, cg: 0 };
    d.change(() => d.book.setMoves([t])); same(d.x.room, d.none.room); const text = read(PlanSide(d)); assert.match(text, /You send Player 1\. You get Player 7\./); assert.match(text, /Open in Trade War Room/); d.change(() => d.book.setMoves([])); });
});
test('opening an old trade never loses a draft that is already there', () => {
  setWhose(null);   // whoever an earlier file signed in isn't here
  onPage(() => { const s = league([{ id: '1', pos: 'WR', type: 'Vet-FAA', left: [20000, 20000] }, { id: '2', pos: 'WR', type: 'Vet-FAA', left: [9000, 9000] }]), d = openDesk(s, officeTeam(s, MINE)), t = (id) => ({ k: 'trade', fid: OTHER, out: [id], in: [], po: [], pi: [], cs: 0, cg: 0 }), sends = (x) => Object.keys(x.gives[MINE].players)[0];
    keepDraft(MINE, fromPlan(MINE, t('1'))); for (let i = 0; i < 15; i++) openIt(d, t('2')); same(sends(currentDraft(MINE)), '2'); same(savedDrafts(MINE).map((x) => sends(x.draft)), ['1'], 'saved once, and never pushed out');
    const [first] = savedDrafts(MINE); keepDraft(MINE, { ...structuredClone(first.draft), note: 'Added later' }); openIt(d, t('2')); same(savedDrafts(MINE).map((x) => x.draft.note), ['Added later'], 'what was added to a saved one is kept too');
    keepDraft(MINE, { ...fromPlan(MINE, t('1')), counterOf: 'x' }); openIt(d, t('2')); assert.equal(currentDraft(MINE).counterOf, 'x', 'a counteroffer stays open'); for (const x of savedDrafts(MINE)) removeSaved(MINE, x.id); keepDraft(MINE, blank(MINE, OTHER)); });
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
  const PLAN = '#/front-office/decisions-and-cap-plan', want = { '#/front-office/cap-plan': PLAN, '#/front-office/cap-plan/saved': `${PLAN}/saved`, '#/front-office/cap-plan/compare': `${PLAN}/compare`, '#/front-office/cap-plan/dates': '#/league/calendar/my-calendar', [`${PLAN}/dates`]: '#/league/calendar/my-calendar', '#/front-office/cap-plan/off-season': '#/league/calendar/my-calendar', '#/front-office/cap-plan/teams': '#/players/contracts/teams', '#/front-office/contract-actions': PLAN, '#/front-office/contract-actions/tags/league': '#/players/contracts/tags', '#/front-office/contract-actions/restructure': `${PLAN}/restructure`, '#/front-office/draft-picks': '#/rookie-draft/my-picks', '#/front-office/roster-and-contracts': '#/front-office/roster' };
  for (const [from, to] of Object.entries(want)) { assert.equal(movedPage(from), to, from); assert.equal(movedPage(to), null, to); } for (const [slug] of KINDS) assert.equal(movedPage(`${PLAN}/${slug}`), null); for (const p of sitePages([])) assert.equal(movedPage(p.href), null, `search leads straight to ${p.href}`);
  assert.equal(typeof openDecision, 'function');
});
test('coverage and strength are different figures: one counts contracts, the other counts startable games', () => {
  each((d, id) => { for (const row of depthOf(d)) { const g = strengthOf(row, d.index); if (!row.signed.length) assert.equal(g, null, `${id} ${row.pos}: nobody signed has no strength, never 0%`); else if (g.share === null) assert.equal(g.games, 0, `${id} ${row.pos}: no games is not known, never 0%`); else assert.ok(g.share >= 0 && g.share <= 100 && g.games > 0); } });
});
test('MFL’s new season, opened and not proven: owners get one sentence, the commissioner every line, and nothing offers to correct a record', () => {
  onPage(() => { const line = (player, expected, shows) => ({ franchiseId: MINE, playerId: '1', player, expected, shows }), base = { ...S, leagueYear: { active: S.season + 1, exceptions: [line('Player A', '$20,000 in 2027', '$22,000 in 2027')], review: [line('Player B', 'No contract: it ended with 2026', 'Tag, $40,000 in 2027')] } };
    assert.equal(SeasonNote(S), null, 'nothing is said until MFL opens it'); assert.match(drawn(SeasonNote(base)).textContent, /MFL has opened its 2027 season.*1 difference is listed for the commissioner/);
    const box = drawn(h('div', null, SeasonChecks(base))), text = box.textContent; for (const word of ['Player A', '$22,000 in 2027', 'Player B', 'Tag, $40,000 in 2027', 'Nothing is corrected from here']) assert.ok(text.includes(word), word); assert.equal(box.querySelectorAll('button').length, 0);
    assert.match(drawn(h('div', null, SeasonChecks(S))).textContent, /Contracts here are for 2026.*Nothing to look at/); });
});
