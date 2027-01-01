// After contracts roll into the next league year: a tagged player still has to go to the auction, last season's moves and charges stay on the page, and one team's
// adjustments that can't be read hold back nobody else's. The rolled league is the real one with MFL's lines moved on a year (tests/lib/rolled_league.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { IDS, rolled, turned } from './lib/rolled_league.mjs';
import { onPage, read, drawn } from './lib/planner_page.mjs';
import { openDesk } from '../src/components/front_office/desk.js';
import { officeTeam } from '../src/data/cap_team.js';
import { standing } from '../src/components/front_office/plan_board_view.js';
import { AdjustmentsTab } from '../src/components/front_office/adjustments_tab.js';
import { MoveList, startMoves } from '../src/components/moves/move_list.js';

const before = await turned(rolled(), { active: 2026 }), after = await turned(rolled({ ended: 'zero' })), desk = (s, id) => openDesk(s, officeTeam(s, id));
const options = (nodes, id) => drawn(nodes).all((n) => n.tagName === 'SELECT' && n.attrs.id === id)[0].all((n) => n.tagName === 'OPTION').map((o) => o.textContent);
test('everybody the rule sends to the auction is still Required once his contract has ended', () => onPage(() => {
  let seen = 0; for (const id of IDS) { const a = desk(before, id), b = desk(after, id); for (const r of a.team.rows) if (standing(a, r)?.how === 'required') { const now = b.team.rows.find((x) => x.id === r.id); if (!now?.ended) continue; seen += 1; assert.deepEqual([standing(b, now).group, standing(b, now).how, standing(b, now).why], ['back', 'required', 'tagged in 2026'], r.name); } }
  assert.ok(seen > 0);
}));
test('the ledger still offers every season, each once, and last season’s entries come from its own books', () => onPage(() => {
  const d = desk(after, '0001'), seasons = options(AdjustmentsTab(d), 'fo-adj-season'); assert.deepEqual(seasons, [...new Set(seasons)]); assert.deepEqual(seasons.slice(0, 3), ['2027 cap', '2026 cap', '2025 cap']);
  const was = desk(before, '0001'); was.view.adj = { season: 2026, team: '0001', type: '', find: '' }; const then = read(AdjustmentsTab(was)).match(/Total on the 2026 cap[^A-Z]*/)[0]; d.view.adj = { season: 2026, team: '0001', type: '', find: '' }; const now = read(AdjustmentsTab(d)); assert.ok(now.includes(then)); assert.doesNotMatch(now, /Room left/);
}));
test('the list of moves keeps last season’s contract moves and charges beside its adds and trades, and its months name their year', () => onPage(() => {
  const list = (s) => MoveList(desk(s, '0008'), { view: startMoves(''), home: '' }).node, count = (s) => Number(read(list(s)).match(/([\d,]+) entries/)[1].replace(',', '')); assert.ok(count(after) >= count(before), `${count(after)} after, ${count(before)} before`);
  const unread = (s) => (read(list(s)).match(/Contract details unavailable/g) ?? []).length; assert.equal(unread(after), unread(before), 'a contract that ended isn’t one that can’t be read');
  const dates = options(list(after), 'fo-activity-dates'); assert.ok(dates.includes('December 2026')); assert.ok(options(list(before), 'fo-activity-dates').includes('December'));
}));
test('one team whose adjustments can’t be read leaves the other eleven listed', async () => {
  const m = rolled(); m.salaryAdjustments.salaryAdjustments.salaryAdjustment.find((x) => x.franchise_id === '0007').amount = 'abc'; const s = await turned(m); assert.equal(s.adjustments.teams.length, 11); assert.ok(!s.adjustments.teams.some((t) => t.franchiseId === '0007'));
});
