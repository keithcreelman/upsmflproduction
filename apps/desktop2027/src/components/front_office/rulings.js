// Rulings and owed picks: what the league has decided, and whether every original pick is still accounted for. Only what is on record is shown.
// Rulings about one team's lineups, and picks held back for one, are kept by the league and can't be read here yet: that is said, never taken as "none".
import { h } from '../../lib/dom.js';
import { RULEBOOK } from '../../data/rulebook.js';
import { SIM_FRANCHISES } from '../../data/sim_franchises.js';
import { dayLabel } from '../../data/cap_team.js';
import { sectionHref } from '../kit/kit.js';
import { plural } from '../../format/index.js';
import { H, Go, table, small } from './desk.js';

const ROUNDS = [1, 2, 3, 4, 5];
/** Where a team's own picks are: {kept, away: [{round, holder}], missing: [round]} or null when the picks aren't loaded. A missing one isn't in MFL's list at all. */
export function ownPicks(inventory, franchiseId, year) {
  const all = (inventory ?? []).filter((p) => p.year === year); if (!all.length) return null;
  const mine = ROUNDS.map((round) => all.find((p) => p.round === round && p.originalFranchiseId === franchiseId) ?? { round, holderFranchiseId: null });
  return { kept: mine.filter((p) => p.holderFranchiseId === franchiseId).map((p) => p.round), away: mine.filter((p) => p.holderFranchiseId && p.holderFranchiseId !== franchiseId).map((p) => ({ round: p.round, holder: p.holderFranchiseId })), missing: mine.filter((p) => !p.holderFranchiseId).map((p) => p.round) };
}
const rounds = (l) => (l.length ? l.map((r) => `Round ${r}`).join(', ') : 'None');
const LIMIT = 'Lineup rulings against a team, and picks held back for one, can’t be read here yet. This page can’t tell you that you owe nothing.';
export function Rulings(d) {
  const { next, me } = d, picks = ownPicks(d.snapshot.draft?.inventory, me, next), decided = RULEBOOK.changes.filter((c) => c.result === 'Commissioner ruling');
  return [H('Rulings and owed picks'),
    picks ? h('p', null, picks.missing.length ? `MFL doesn’t list your own ${next} pick in ${rounds(picks.missing)}. This page can’t say why.` : `MFL lists all ${plural(ROUNDS.length, 'pick')} you started with for ${next}. ${picks.away.length ? `You traded ${plural(picks.away.length, 'pick')}: ${picks.away.map((p) => `Round ${p.round} to ${d.teamOf(p.holder)}`).join(', ')}.` : 'You still have all of them.'}`) : h('p', { class: 'muted' }, 'Draft picks aren’t available right now.'),
    h('p', { class: 'muted' }, LIMIT),
    decided.length ? [h('p', null, h('b', null, 'League-wide rulings on record')), h('ul', { class: 'fo-rulings' }, decided.map((c) => h('li', null, small(dayLabel(c.date)), ' ', c.title)))] : null,
    h('p', null, Go('Every decision, with its vote', sectionHref('rules-help', 'Proposals and changes')))];
}
/** Every team's own picks for next season. */
export function OwedPicks(d) {
  const { next, me } = d, inventory = d.snapshot.draft?.inventory; if (!ownPicks(inventory, me, next)) return null;
  return [H(`Every team’s own ${next} picks`), table(`Every team’s own ${next} picks`, [['Team', 'l'], ['Still has', 'l'], ['Traded away', 'l'], ['Not in MFL’s list', 'l']], SIM_FRANCHISES.map((f) => { const p = ownPicks(inventory, f.id, next); return { class: f.id === me ? 'is-mine' : null, cells: [f.name, rounds(p.kept), p.away.length ? p.away.map((x) => h('span', { class: 'gd-block' }, `Round ${x.round} to ${d.teamOf(x.holder)}`)) : 'None', rounds(p.missing)] }; }), { stack: true }),
    h('p', { class: 'muted' }, 'A pick given up as a penalty can still be in MFL’s list. ' + LIMIT.replace(' This page can’t tell you that you owe nothing.', ''))];
}
