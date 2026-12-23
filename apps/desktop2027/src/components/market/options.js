// The players in a menu: grouped by position, highest salary first, each with his salary and, for a drop, what cutting him costs.
import { h } from '../../lib/dom.js';
import { moneyExact, POSITIONS } from '../../format/index.js';
import { playerName, ROSTER_STATUS } from '../../data/player_index.js';
import { officeTeam } from '../../data/cap_team.js';

export const NO_POSITION = 'Position not listed';
const salary = (p) => (p.contract ? moneyExact(p.contract.currentSalary) : 'salary not on file');
/** The words for one player. `cut` is his row's answer from officeTeam(), when this is a menu of drops. */
export const optionText = (p, cut) => [playerName(p), salary(p), p.rosterStatus === 'ROSTER' ? null : ROSTER_STATUS[p.rosterStatus]?.toLowerCase(),
  cut ? (cut.cost === null ? 'cut cost not known' : cut.cost === 0 ? 'no cut penalty' : `${moneyExact(cut.cost)} cut penalty`) : null].filter(Boolean).join(' · ');
export function playerOptions(players, cutOf = () => null) {
  const order = (a, b) => (b.contract?.currentSalary ?? -1) - (a.contract?.currentSalary ?? -1) || playerName(a).localeCompare(playerName(b));
  return [...POSITIONS, null].map((pos) => [pos, players.filter((p) => p.pos === pos).sort(order)]).filter(([, list]) => list.length)
    .map(([pos, list]) => h('optgroup', { label: pos ?? NO_POSITION }, list.map((p) => h('option', { value: p.id }, optionText(p, cutOf(p.id))))));
}
/** Drop options for a team's active players. */
export function dropOptions(snapshot, franchiseId, players) {
  const cuts = new Map(officeTeam(snapshot, franchiseId).rows.map((r) => [r.id, r.cut]));
  return playerOptions(players, (id) => cuts.get(id));
}
