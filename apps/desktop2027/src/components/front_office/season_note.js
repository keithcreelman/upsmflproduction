// Which season the contracts on screen are for, when MFL has moved on and this page hasn't, or has found something to look at. Nothing here corrects a record.
import { h } from '../../lib/dom.js';
import { seasonState } from '../../data/league_season.js';
import { franchiseById } from '../../data/sim_franchises.js';
import { easternDay } from '../../data/cap_team.js';
import { leagueNow } from '../../live/league_clock.js';
import { plural } from '../../format/index.js';
import { StackTable } from '../draft/bits.js';

const stateOf = (snapshot) => seasonState(snapshot, easternDay(leagueNow() / 1000));
/** For every owner: one sentence, only while MFL's new season can't be used yet. */
export function SeasonNote(snapshot) {
  const { notice, exceptions } = stateOf(snapshot);
  return notice ? h('p', { class: 'fo-check is-info', role: 'status' }, notice, exceptions.length ? ` ${plural(exceptions.length, 'difference')} ${exceptions.length === 1 ? 'is' : 'are'} listed for the commissioner.` : '') : null;
}
const List = (caption, rows) => StackTable({ caption, tableClass: 'ut-table', rows, columns: [{ key: 'player', label: 'Player or part', id0: true, render: (r) => r.player ?? 'Whole league or team' }, { key: 'team', label: 'Team', render: (r) => (r.franchiseId ? franchiseById(r.franchiseId)?.name ?? r.franchiseId : 'All') }, { key: 'expected', label: 'Expected' }, { key: 'shows', label: 'MFL shows' }] });
/** For the commissioner: every difference, and every new contract that isn't on a record this page can read. */
export function SeasonChecks(snapshot) {
  const { confirmed, notice, exceptions, review } = stateOf(snapshot), none = !exceptions.length && !review.length;
  return [h('p', null, notice ?? `Contracts here are for ${confirmed}.`), exceptions.length ? [h('h4', null, 'Differences to settle on MFL'), List('Differences to settle on MFL', exceptions)] : null, review.length ? [h('h4', null, 'New contracts to check'), h('p', { class: 'muted' }, 'Tags, extensions and restructures that fit the earlier contract. MFL’s terms are used.'), List('New contracts to check', review)] : null,
    none ? h('p', { class: 'muted' }, 'Nothing to look at.') : h('p', { class: 'muted cap' }, 'Nothing is corrected from here.')].flat();
}
