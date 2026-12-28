// Players › Buy low: starters on other UPS teams whose scoring has dipped while their chances held. It is research about players somebody already has, so it stands apart
// from the free agents. It has no bid, no add and no trade in it, and it doesn't say that a team would move anybody.
import { h } from '../../lib/dom.js';
import { DataTable } from '../table/table.js';
import { moneyExact, plural } from '../../format/index.js';
import { franchiseById } from '../../data/sim_franchises.js';
import { playerIndex } from '../../data/player_index.js';
import { statisticsBook } from '../../data/statistics_model.js';
import { DIP, dipOf, partWord, rolesOf } from '../../data/market_finds.js';
import { recentWeeks } from '../../data/market_facts.js';
import { nextColumns, weekFacts } from '../front_office/matchup_view.js';
import { PlayerButton } from './parts.js';
import { openPlayerProfile } from './profile.js';
import { Help } from '../market/bits.js';

const one = (v) => v.toFixed(1), small = (t) => h('small', null, t), none = (t) => h('span', { class: 'muted' }, t), two = (...x) => h('span', { class: 'mx-proj' }, ...x);
/** The players: on another UPS team, a starter by season PPG at his position, down in his last four games, with his chances held. Best season first. */
export function buyLow(index, franchiseId, roles) {
  return index.players.filter((p) => p.franchiseId && p.franchiseId !== franchiseId).map((p) => ({ id: p.id, pos: p.pos, player: p, dip: dipOf(p, index, roles) })).filter((r) => r.dip).sort((a, b) => b.player.ppg - a.player.ppg || a.id.localeCompare(b.id));
}
export function BuyLow({ snapshot, franchiseId }) {
  const index = playerIndex(snapshot), roles = rolesOf(statisticsBook(), index), rows = roles ? buyLow(index, franchiseId, roles) : [], host = h('div', { class: 'pl-buylow' }), weeks = recentWeeks(index.through);
  const open = (p, opener) => openPlayerProfile(p.id, opener, { snapshot, onClose: () => {} });
  let waiting = false; const later = () => { if (waiting) return; waiting = true; queueMicrotask(() => { waiting = false; if (host.isConnected) draw(); }); };
  function draw() {
    const next = nextColumns(weekFacts({ index, snapshot }, later)), pay = (p) => p.contract?.currentSalary;
    host.replaceChildren(h('p', { class: 'pl-buylow-top' }, h('span', { class: 'ulab mk-info', title: 'A proposed list to try. It may change after the commissioner’s review.' }, 'Proposed'), ' ', h('b', null, 'Already on other UPS teams, not free agents. '), roles ? `${plural(rows.length, 'starter')} down at least ${Math.round(100 - 100 * DIP.points)}% over the last four games while keeping at least ${Math.round(100 * DIP.chances)}% of their chances.` : 'This needs NFL box scores, which aren’t available here.'),
      ...(rows.length ? [DataTable({ caption: 'Starters on other UPS teams who are down lately', tableClass: 'pl-buylow-t', rows, sort: { key: 'ppg', dir: 'desc' }, columns: [
        { key: 'name', label: 'Player', id0: true, phone: 'name', render: (r) => PlayerButton(r.player, open, { pos: true }) },
        { key: 'own', label: 'UPS team', sortable: true, phone: 'under', sortValue: (r) => franchiseById(r.player.franchiseId)?.name ?? null, render: (r) => franchiseById(r.player.franchiseId)?.name ?? none('Not known') },
        { key: 'pay', label: 'Salary', num: true, sortable: true, sortValue: (r) => pay(r.player) ?? null, render: (r) => (Number.isFinite(pay(r.player)) ? two(h('b', null, moneyExact(pay(r.player))), small(r.player.contract.remainingYears >= 1 ? `through ${index.season + r.player.contract.remainingYears - 1}` : 'contract over')) : none('Not recorded')), phone: 'under' },
        { key: 'ppg', label: 'Season PPG', phoneLabel: 'PPG', num: true, sortable: true, phone: 'figure', sortValue: (r) => r.player.ppg, render: (r) => one(r.player.ppg) },
        { key: 'dip', label: 'Last 4 games', sub: 'PPG, and before them', num: true, sortable: true, phone: 'figure', sortValue: (r) => r.dip.lately / r.dip.before, render: (r) => two(h('b', null, one(r.dip.lately)), small(`from ${one(r.dip.before)}`)) },
        { key: 'chances', label: 'His chances', sub: 'last 4 weeks, a game', num: true, sortable: true, sortValue: (r) => r.dip.now / r.dip.was, render: (r) => two(h('b', null, one(r.dip.now)), small(`from ${one(r.dip.was)} ${partWord(r.pos)}`)) },
        { key: 'nx', label: 'Next opponent', render: (r) => next.nx.render(r) }] })] : []),
      Help(['Starter means inside the places UPS teams start at his position, by season points a game.', `Last four games are his own last four. Chances are NFL Weeks ${weeks[0]} to ${weeks[1]} against the weeks before. Defenders aren’t here, because their chances aren’t counted.`, 'On 2021 to 2025, starters in a slump won back about half of what they had lost, whether or not their chances held. This says he is down, not that he will bounce back.', 'Being here says nothing about whether his team would trade him.'], 'How to read this list'));
  }
  draw(); return [host];
}
