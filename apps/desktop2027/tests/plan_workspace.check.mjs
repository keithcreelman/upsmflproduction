// The Cap Plan as one page: one plan selector, and the choices, next season's roster and the figures all about the plan it names. What may be sent is judged by
// the league's own commitments, never by a plan. Strength is one calculation wherever it is shown, and a second quarterback is never required.
import test from 'node:test';
import assert from 'node:assert/strict';
import { APP } from './lib/files.mjs';
import { readPinnedProjection } from '../scripts/lib/hosted_snapshot.mjs';
import { onPage, drawn, read, buttons } from './lib/planner_page.mjs';
import { league, MINE } from './lib/planner_world.mjs';
import { officeTeam } from '../src/data/cap_team.js';
import { rolled, turned } from './lib/rolled_league.mjs';
import { SIM_FRANCHISES } from '../src/data/sim_franchises.js';
import { unusedName } from '../src/data/plans.js';
import { pending } from '../src/live/pending.js';
import { openDesk } from '../src/components/front_office/desk.js';
import { optionsOf, executeOf, Chips } from '../src/components/front_office/decision.js';
import { byDeadline, DecisionsTab } from '../src/components/front_office/decisions_page.js';
import { PlanPick } from '../src/components/front_office/workspace.js';
import { Board, standing, released, setBy, narrowOf } from '../src/components/front_office/plan_board_view.js';
import { NextSeasonSummary, depthOf, strengthOf, Strength } from '../src/components/front_office/next_season_view.js';
import { positionStrength, superflexChoices, QB_LOOKED_AT } from '../src/data/roster_strength.js';
import { topTwelveWeeks } from '../src/data/starter_level.js';
import { DraftAuctionPrep, offDesk } from '../src/components/home/offseason_view.js';

const S = readPinnedProjection(APP), TEAMS = SIM_FRANCHISES.map((f) => f.id), PEOPLE = [{ id: '1', pos: 'WR', type: 'Vet-FAA', left: [20000, 20000] }, { id: '2', pos: 'RB', type: 'Vet-WW', left: [5000], got: { kind: 'blindBid', on: '2026-12-09T09:00:00-05:00' } }];
const world = (fn, people = PEOPLE) => onPage((said) => { const s = league(people), open = () => openDesk(s, officeTeam(s, MINE)), d = open(); d.book.edit((b) => { b.list = [{ id: 'a', n: 'My plan', moves: [], buys: [], pk: {}, cap: {} }]; b.cur = 'a'; b.saved = []; b.checks = []; }); return fn(open, said); });
const strip = (page) => page.all((p) => /\bsc-figs\b/.test(p.className ?? ''))[0].textContent.replace(/\s+/g, ' '), openMenu = (d) => { d.view.managing = 'plan'; return drawn(PlanPick(d, 'plan')); };

test('one selector starts, copies, renames, switches, compares and deletes, and is the only one on the page', () => world((open) => {
  const words = (d) => openMenu(d).all((p) => p.tagName === 'BUTTON').map((b) => b.textContent); for (const w of ['New', 'Duplicate', 'Rename', 'Delete', 'Save a version']) assert.ok(words(open()).includes(w), w); assert.match(read(PlanPick(open(), 'plan')), /Compare/);
  const page = drawn(DecisionsTab(open(), 'plan')); assert.equal(page.all((p) => p.className === 'sc-pick').length, 1); assert.equal(page.all((p) => p.tagName === 'SELECT').filter((p) => /^(plan|scenario)$/i.test(p.attrs['aria-label'] ?? '')).length, 0, 'no second menu of plans');
  buttons(openMenu(open()), /^Duplicate$/)[0].heard.click({}); assert.deepEqual(open().book.plans.map((p) => p.n), ['My plan', 'My plan, copy']); assert.equal(open().book.plan.n, 'My plan, copy');
  const d = open(); d.view.naming = 'Keep him'; const save = drawn(PlanPick((d.view.managing = 'plan', d), 'plan')); buttons(save, /^Save name$/)[0].heard.click({}); assert.equal(open().book.plan.n, 'Keep him'); assert.equal(open().view.managing, false, 'the list closes once it is named');
  openMenu(open()).all((p) => p.className === 'sc-item')[0].heard.click({}); assert.equal(open().book.plan.n, 'My plan');
  const left = open(); left.view.managing = 'plan'; drawn(PlanPick(left, 'moves')); assert.equal(left.view.managing, false, 'a list left open doesn’t follow the owner to another page');
}));
test('the choices, the roster and the figures all follow the plan that is open', () => world((open) => {
  open().book.add(null, 'Cut him'); const cut = open(); cut.toggle({ k: 'cut', id: '1', at: 'end' });
  const all = () => { const d = open(); return { figures: strip(drawn(DecisionsTab(d, 'plan'))), group: standing(d, d.team.rows.find((r) => r.id === '1')).group, chosen: optionsOf(d, d.team.rows.find((r) => r.id === '1')).filter((o) => o.on).map((o) => o.key), page: read(DecisionsTab(d, 'moves')) }; };
  const on = all(); assert.equal(on.group, 'back'); assert.deepEqual(on.chosen, ['cutend']); assert.match(on.page, /In “Cut him”/); open().book.open('a'); const off = all(); assert.equal(off.group, 'signed'); assert.deepEqual(off.chosen, []); assert.notEqual(on.figures, off.figures); assert.match(off.page, /In “My plan”/);
  for (const at of ['plan', 'moves']) assert.equal(strip(drawn(DecisionsTab(open(), at))), off.figures, `${at}: the same figures`);
}));
test('what can be sent is judged by the league’s commitments: another planned move neither allows it nor stops it', () => world((open) => {
  const of = (d) => { const r = d.team.rows.find((x) => x.id === '2'); return optionsOf(d, r).filter((o) => !o.before.length).map((o) => [o.key, JSON.stringify(executeOf(d, r, o))]); }, before = of(open()); assert.ok(before.length > 2);
  open().toggle({ k: 'cut', id: '1' }); assert.deepEqual(of(open()), before);
}));
test('a cut planned for the end of the season has no way to be sent, on any of the 12 teams', () => onPage(() => {
  let n = 0; for (const id of TEAMS) { const d = openDesk(S, officeTeam(S, id)); for (const r of d.team.rows) for (const o of d.terms(r.id) ? optionsOf(d, r) : []) if (o.k === 'cut' && o.move.at === 'end') { const run = executeOf(d, r, o); n++; assert.equal(run.id, undefined, `${id} ${r.name}`); assert.ok(run.why); } } assert.ok(n > 100, `${n} looked at`);
}));
test('a cut MFL hasn’t confirmed holds back a second cut and any new contract for that player, and nobody else’s', () => world((open) => {
  const sent = pending.begin(MINE, { key: 'c', action: 'roster_move', playerId: '2', title: 'Drop him', move: 'drop' }); pending.end(MINE, sent, 'no_answer');
  try { const d = open(), run = (id, k) => { const r = d.team.rows.find((x) => x.id === id); return executeOf(d, r, optionsOf(d, r).find((o) => o.k === k)); }; for (const k of ['cut', 'mym']) assert.match(run('2', k).why, /“Drop him” is pending/, k); assert.equal(run('1', 'cut').id, 'roster_move'); } finally { pending.end(MINE, sent, 'refused'); }
}));
test('a list of one kind of choice is sorted by that choice’s own day', () => world((open) => {
  const d = open(), all = byDeadline(d), one = byDeadline(d, ['ext']); assert.ok(all.due.some((g) => g.open && g.list.some((z) => z.r.id === '2')), 'his MYM is open now'); assert.ok(!one.due.some((g) => g.open && g.list.some((z) => z.r.id === '2')), 'his extension isn’t');
}));
test('two plans never have the same name, however they were made', () => world((open) => {
  const press = (re) => { open().view.naming = null; buttons(openMenu(open()), re)[0].heard.click({}); }, names = () => open().book.plans.map((p) => p.n), save = (n) => { const d = open(); d.view.naming = n; d.view.managing = 'plan'; buttons(drawn(PlanPick(d, 'plan')), /^Save name$/)[0].heard.click({}); };
  press(/^Duplicate$/); open().book.open('a'); press(/^Duplicate$/); assert.equal(new Set(names()).size, 3, names().join()); save('My plan'); assert.equal(new Set(names()).size, 3, names().join()); save('x'.repeat(40)); press(/^Duplicate$/); assert.equal(new Set(names()).size, 4, names().join()); assert.ok(names().every((n) => n.length <= 40));
}));
test('a plan’s name is its own whatever its capitals, and never longer than 40 letters', () => {
  const plans = [{ id: 'a', n: 'My plan' }, { id: 'b', n: 'My plan, another way' }]; assert.equal(unusedName(plans, 'MY PLAN'), 'MY PLAN 2'); assert.equal(unusedName(plans, 'my plan', 'a'), 'my plan'); assert.equal(unusedName(plans, 'My plan, another way'), 'My plan, another way 2');
  const emoji = 'x'.repeat(39) + '🏈'; assert.equal(unusedName([], emoji), 'x'.repeat(39), 'a name never ends inside an emoji'); assert.ok(unusedName([{ id: 'c', n: 'x'.repeat(37) }], `${'x'.repeat(37)}🏈🏈`).isWellFormed());
  const long = 'x'.repeat(50); assert.equal(unusedName([{ id: 'c', n: 'x'.repeat(40) }], long).length, 40);
});
test('undoing a step made in another plan opens that one, and says which', () => world((open, said) => {
  open().book.add(null, 'Two'); open().toggle({ k: 'cut', id: '1' }); open().book.open('a'); const d = open(); d.undo(); assert.equal(open().book.plan.n, 'Two'); assert.match(said(), /Undone in “Two”, which is open again/); d.redo(); assert.match(said(), /^Done again\. “My plan” is open\./);
}));
test('a cut planned for after the season opens as that one, and an extension that is done holds nothing back', () => world((open) => {
  open().toggle({ k: 'cut', id: '1', at: 'end' }); const d = open(), r = d.team.rows.find((x) => x.id === '1'), chips = drawn(Chips(d, r, { open: () => {} })).all((p) => p.className?.startsWith('dc-cut'))[0]; assert.match(chips.attrs['aria-label'], /^Cut after the season/);
  let picked = null; const again = drawn(Chips(d, r, { open: (k) => { picked = k; } })).all((p) => p.className?.startsWith('dc-cut'))[0]; again.heard.click({ currentTarget: again }); assert.equal(picked, 'cutend');
}));
test('an extension that is already on record holds nothing back', () => world((open) => {
  open().book.edit((b) => { b.list[0].moves = [{ k: 'ext', id: '1', years: 2, was: [0, -20000, -20000, 0], since: Date.parse('2026-12-14T12:00:00Z') }, { k: 'rs', id: '1', to: [15000, 25000] }]; }); const d = open(), r = d.team.rows.find((x) => x.id === '1'); assert.ok(d.x.items[0].done, 'it is finished');
  const o = optionsOf(d, r).find((q) => q.k === 'rs'); assert.deepEqual(o.before, []); assert.doesNotMatch(executeOf(d, r, o).why ?? '', /has to be completed first/);
}, [{ id: '1', pos: 'WR', type: 'Vet-Ext2', left: [10000, 20000, 20000] }]));
test('once contracts have rolled over, a cut after the season isn’t offered, and an old one says it needs a new choice', async () => {
  const s = await turned(rolled({ ended: 'zero' })), id = TEAMS.find((t) => onPage(() => { const d = openDesk(s, officeTeam(s, t)); return d.team.rows.some((r) => d.terms(r.id)?.y.length > 1); }));
  onPage(() => { const open = () => openDesk(s, officeTeam(s, id)), d = open(), r = d.team.rows.find((x) => d.terms(x.id)?.y.length > 1); let n = 0; for (const x of d.team.rows) if (d.terms(x.id)) { n++; assert.ok(!optionsOf(d, x).some((o) => o.move.at === 'end'), x.name); } assert.ok(n > 5);
    d.book.edit((b) => { b.list = [{ id: 'a', n: 'Old', moves: [{ k: 'cut', id: r.id, at: 'end' }], buys: [], pk: {}, cap: {} }]; b.cur = 'a'; }); const e = open(), old = optionsOf(e, r).find((o) => o.move.at === 'end'), run = executeOf(e, r, old); assert.equal(run.id, undefined); assert.match(run.why, /rolled over, so this needs a new choice/); });
});
test('money that can’t move isn’t offered as a restructure', () => world((open) => {
  const d = open(), rs = (id) => optionsOf(d, d.team.rows.find((r) => r.id === id)).find((o) => o.k === 'rs'); assert.equal(rs('3').ok, false); assert.match(rs('3').why, /already \$1,000/); assert.equal(rs('4').ok, true);
}, [...PEOPLE, { id: '3', pos: 'PK', type: 'Vet-FAA', left: [1000, 1000, 1000] }, { id: '4', pos: 'WR', type: 'Vet-FAA', left: [9000, 9000, 9000] }]));

const qb = (id, ppg) => ({ id, pos: 'QB', ppg, player: null }), man = (id, pos, ppg) => ({ id, pos, ppg, player: null }), NEED = { QB: 1, RB: 2, WR: 2, TE: 1 };
test('quarterbacks are looked at two deep, and the superflex goes to the best man left whatever his position', () => {
  const d = onPage(() => openDesk(S, officeTeam(S, TEAMS[0]))), two = positionStrength('QB', [qb('c', 9), qb('a', 22), qb('b', 17)], 1, d.index); assert.equal(QB_LOOKED_AT, 2); assert.deepEqual(two.looked.map((p) => p.row.id), ['a', 'b']); assert.equal(positionStrength('QB', [], 1, d.index), null); assert.equal(two.share, null, 'nobody with games is not known, never 0%');
  const skill = [man('r1', 'RB', 20), man('r2', 'RB', 18), man('r3', 'RB', 15), man('w1', 'WR', 19), man('w2', 'WR', 17), man('w3', 'WR', 14), man('w4', 'WR', 12), man('t1', 'TE', 10)], best = (list) => superflexChoices(list, NEED, d.index).choices.map((p) => p.row.id);
  assert.deepEqual(best([qb('a', 22), qb('b', 17), ...skill]), ['b', 'w4'], 'the flex takes r3 and w3 first'); assert.deepEqual(best([qb('a', 22), qb('b', 8), ...skill]), ['w4', 'b']); assert.deepEqual(best([qb('a', 22), ...skill]), ['w4'], 'one quarterback is enough'); assert.deepEqual(best([qb('a', 22)]), []);
});
test('a team with one quarterback and a spare RB, WR or TE has its superflex covered', () => world((open) => {
  const { lineup } = open().none; assert.equal(lineup.short.QB ?? 0, 0); assert.equal(lineup.sf, 0);
}, [{ id: '9', pos: 'QB', type: 'Vet-FAA', left: [5000, 5000] }, ...[1, 2, 3, 4].map((n) => ({ id: `r${n}`, pos: 'RB', type: 'Vet-FAA', left: [5000, 5000] })), ...[1, 2, 3].map((n) => ({ id: `w${n}`, pos: 'WR', type: 'Vet-FAA', left: [5000, 5000] })), { id: 't', pos: 'TE', type: 'Vet-FAA', left: [5000, 5000] }]));
test('all 12 teams: a position’s strength is the same on Home, the Roster and the Cap Plan', () => onPage(() => {
  let named = 0; for (const id of TEAMS) {
    const d = openDesk(S, officeTeam(S, id)); d.book.edit((b) => { b.list = [{ id: 'a', n: 'My plan', moves: [], buys: [], pk: {}, cap: {} }]; b.cur = 'a'; }); const x = openDesk(S, officeTeam(S, id)), home = offDesk(S, id), roster = read(NextSeasonSummary(x)), plan = read(Board(x, { decide: '', byDeadline }).node);
    for (const [i, r] of depthOf(x).entries()) { const words = read(Strength(x, r)).trim(), h = depthOf(home)[i]; assert.deepEqual(h.signed.map((p) => p.id), r.signed.map((p) => p.id)); assert.deepEqual(strengthOf(h, home.index)?.share, strengthOf(r, x.index)?.share); if (words.length > 3) { named++; assert.ok(roster.includes(words), `${id} ${r.pos}, Roster: ${words}`); assert.ok(plan.includes(words), `${id} ${r.pos}, Cap Plan`); } }
    const best = strengthOf(depthOf(x).find((r) => r.pos === 'QB'), x.index)?.looked[0]?.row; if (best?.player) { const t = topTwelveWeeks(best.player, x.index); if (t) assert.match(roster, new RegExp(`top-12 weeks ${Math.round((100 * t.top) / t.games)}%`, 'i')); }
  } assert.ok(named > 60, `${named} compared`);
}));

test('the board: everybody stands in one group, by position and by deadline alike, and nobody expiring is said to be going to the auction', () => onPage(() => {
  let required = 0, shown = 0; for (const id of TEAMS) {
    const d = openDesk(S, officeTeam(S, id)); d.change(() => d.book.edit((b) => { b.list = [{ id: 'a', n: 'My plan', moves: [], buys: [], pk: {}, cap: {} }]; b.cur = 'a'; })); Object.assign(narrowOf(d), { pos: '', who: '', find: '' });
    const ids = (by) => { setBy(by); return drawn(Board(d, { decide: '', byDeadline }).node).all((p) => p.className === 'fo-nm' && /^pb-/.test(p.attrs['data-fk'] ?? '')).map((p) => p.attrs['data-player']).sort(); }, had = d.team.rows.filter((r) => d.terms(r.id)).map((r) => r.id).sort();
    assert.deepEqual(ids('position'), had, `${id} by position`); assert.deepEqual(ids('deadline'), had, `${id} by deadline`); setBy('position'); shown += had.length;
    for (const r of d.team.rows) { const s = standing(d, r); if (!s) continue; if (s.group === 'back') { required++; assert.equal(s.how, 'required', `${id} ${r.name}: nothing is planned`); assert.ok(r.tagLimit?.state === 'locked' || s.why === 'no option left', r.name); } if (s.group === 'signed') assert.equal(s.how, 'under'); }
    for (const p of released(d)) assert.ok(!d.team.rows.some((r) => r.id === p.id), 'released is what MFL shows');
  } assert.ok(required >= 5 && shown > 300, `${required} required, ${shown} shown`);
}));
test('a player only the plan keeps says Planned; letting him go is Planned too, moves no figure, sends nothing, and planning a contract takes it back', () => world((open) => {
  const at = (id) => { const d = open(); return standing(d, d.team.rows.find((r) => r.id === id)); }, page = () => read(Board(open(), { decide: '', byDeadline }).node); assert.deepEqual([at('1').group, at('1').how], ['signed', 'under']); assert.equal(at('2').group, 'expiring');
  const before = open().x.room; open().change(() => open().book.letGo('2', true)); assert.deepEqual([at('2').group, at('2').how, at('2').why], ['back', 'planned', 'your choice']); assert.deepEqual(open().x.room, before); assert.equal(open().book.plan.moves.length, 0); assert.match(page(), /Planned.{0,3}your choice/); assert.match(read(DecisionsTab(open(), 'moves')), /Letting go, for planning only/);
  open().toggle({ k: 'mym', id: '2', years: 2 }); assert.deepEqual([at('2').group, at('2').how], ['signed', 'planned']); assert.match(page(), /Planned: MYM, two years/); assert.deepEqual(open().book.plan.go, []); open().book.undo(); assert.equal(at('2').group, 'back', 'undo brings the choice back');
  open().book.letGo('2', false); open().toggle({ k: 'cut', id: '1', at: 'end' }); assert.deepEqual([at('1').group, at('1').how, at('1').why], ['back', 'planned', 'cut after the season']);
}));
