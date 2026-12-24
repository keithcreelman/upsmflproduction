// Where every team's money is: by position, and by how long its contracts run. The same rule as the cap: taxi doesn't count, injured reserve counts at half this season.
import { h } from '../../lib/dom.js';
import { POSITIONS, plural } from '../../format/index.js';
import { usd, small, table } from './desk.js';

const sum = (l) => l.reduce((a, v) => a + v, 0);
/** teams: officeTeam results. -> [{id, spent: {pos: dollars}, rank: {pos: place}, other, total, unknown}] in the order given. Ties share a place. */
export function spendingByPosition(teams) {
  const list = teams.map((t) => { const on = t.rows.filter((r) => r.status !== 'taxi'), known = on.filter((r) => r.counts !== null); return { id: t.franchiseId, spent: Object.fromEntries(POSITIONS.map((p) => [p, sum(known.filter((r) => r.pos === p).map((r) => r.counts))])), other: sum(known.filter((r) => !POSITIONS.includes(r.pos)).map((r) => r.counts)), total: sum(known.map((r) => r.counts)), unknown: on.length - known.length }; });
  return list.map((t) => ({ ...t, rank: Object.fromEntries(POSITIONS.map((p) => [p, 1 + list.filter((o) => o.spent[p] > t.spent[p]).length])) }));
}
/** How many contracts end after this season, after next, and so on. -> [{id, by: [{count, salary}] for 1, 2 and 3 or more years left, none}] */
export const contractLengths = (teams) => teams.map((t) => { const of = (test) => { const l = t.rows.filter((r) => r.contract && test(r.contract.remainingYears)); return { count: l.length, salary: sum(l.map((r) => r.contract.currentSalary)) }; }; return { id: t.franchiseId, by: [of((n) => n === 1), of((n) => n === 2), of((n) => n >= 3)], none: t.rows.filter((r) => !r.contract).length }; });

export function SpendingTable(d, teams) {
  const { season } = d.team, rows = spendingByPosition(teams), other = rows.some((r) => r.other), missing = sum(rows.map((r) => r.unknown));
  return [table('Spending by position', [['Team', 'l'], ...POSITIONS, ...(other ? ['No position'] : []), 'Total'], rows.map((r) => ({ class: r.id === d.me ? 'is-mine' : null, cells: [d.teamOf(r.id), ...POSITIONS.map((p) => [usd(r.spent[p]), small(` ${r.rank[p]}`)]), ...(other ? [usd(r.other)] : []), h('b', null, usd(r.total))] })), { stack: true, cls: 'fo-spread' }),
    h('p', { class: 'muted' }, `What counts on the ${season} cap. The small number is the team’s place in the league, with 1 the most spent. Taxi players don’t count, and injured reserve counts at half.${missing ? ` ${plural(missing, 'player')} with no contract on record ${missing === 1 ? 'is' : 'are'} left out.` : ''}`)];
}
export function LengthTable(d, teams) {
  const { season } = d.team, rows = contractLengths(teams), cell = (c) => [String(c.count), small(` ${usd(c.salary)}`)];
  return [table('Contracts by when they end', [['Team', 'l'], `End after ${season}`, `End after ${season + 1}`, `End after ${season + 2} or later`], rows.map((r) => ({ class: r.id === d.me ? 'is-mine' : null, cells: [d.teamOf(r.id), ...r.by.map(cell)] })), { stack: true }),
    h('p', { class: 'muted' }, `The number of contracts, and their ${season} salaries. Taxi and injured reserve are included.`)];
}
