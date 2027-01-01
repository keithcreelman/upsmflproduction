// Which season the contracts on screen are for, when MFL has moved on and this page hasn't, or has found something to look at. Nothing here corrects a record.
import { h } from '../../lib/dom.js';
import { seasonState } from '../../data/league_season.js';
import { franchiseById } from '../../data/sim_franchises.js';
import { easternDay } from '../../data/cap_team.js';
import { leagueNow } from '../../live/league_clock.js';
import { plural } from '../../format/index.js';
import { StackTable } from '../draft/bits.js';

const stateOf = (snapshot) => seasonState(snapshot, easternDay(leagueNow() / 1000));
/** For an owner: one sentence, only while MFL's new season can't be used yet, or while this team's own records differ. Another team's difference is never said here. */
export function SeasonNote(snapshot, id = null) {
  const { notice, exceptions, held, confirmed } = stateOf(snapshot);
  if (id && held.includes(id)) { const own = exceptions.filter((e) => (e.teams ?? [e.franchiseId]).includes(id)).length; return h('p', { class: 'fo-check is-info', role: 'status' }, `${plural(own, 'difference')} between MFL’s ${confirmed} records for this team and the last ones confirmed ${own === 1 ? 'is' : 'are'} listed for the commissioner. ${confirmed} cap room isn’t shown until ${own === 1 ? 'it is' : 'they are'} settled. Other teams aren’t held up by it.`); }
  return notice ? h('p', { class: 'fo-check is-info', role: 'status' }, notice, exceptions.length ? ` ${plural(exceptions.length, 'difference')} ${exceptions.length === 1 ? 'is' : 'are'} listed for the commissioner.` : '') : null;
}
const List = (caption, rows) => StackTable({ caption, tableClass: 'ut-table', rows, columns: [{ key: 'player', label: 'Player or part', id0: true, render: (r) => r.player ?? 'Whole league or team' }, { key: 'team', label: 'Team', render: (r) => (r.franchiseId ? franchiseById(r.franchiseId)?.name ?? r.franchiseId : 'All') }, { key: 'expected', label: 'Expected' }, { key: 'shows', label: 'MFL shows' }] });
/** For the commissioner: every difference, and every new contract that isn't on a record this page can read. */
export function SeasonChecks(snapshot) {
  const { confirmed, notice, exceptions, review, held } = stateOf(snapshot), none = !exceptions.length && !review.length;
  return [h('p', null, notice ?? `Contracts here are for ${confirmed}.${held.length ? ` ${plural(held.length, 'team')} held until ${held.length === 1 ? 'its' : 'their'} differences are settled: ${held.map((t) => franchiseById(t)?.name ?? t).join(', ')}. Every other team has moved on.` : ''}`), exceptions.length ? [h('h4', null, 'Differences to settle on MFL'), List('Differences to settle on MFL', exceptions)] : null, review.length ? [h('h4', null, 'New contracts to check'), h('p', { class: 'muted' }, 'Tags, extensions and restructures that fit the earlier contract. MFL’s terms are used.'), List('New contracts to check', review)] : null,
    none ? h('p', { class: 'muted' }, 'Nothing to look at.') : h('p', { class: 'muted cap' }, 'Nothing is corrected from here.')].flat();
}
